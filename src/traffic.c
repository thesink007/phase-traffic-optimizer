/* PHASE: demand-aware signal timing and multi-cycle simulation.
   A deterministic simulation model, not a real traffic controller. */
#include <string.h>
#include "traffic.h"

void initializeLanes(Lane lanes[])
{
    int i;
    strcpy(lanes[0].name, "North");
    strcpy(lanes[1].name, "South");
    strcpy(lanes[2].name, "East");
    strcpy(lanes[3].name, "West");
    for (i = 0; i < LANES; i++) {
        lanes[i].vehicles = 0;
        lanes[i].arrivals = 0;
        lanes[i].greenTime = 30;
        lanes[i].redTime = 90;
        lanes[i].congestion = 0;
    }
}

int findEmergencyLane(Lane lanes[], char emergency[])
{
    int i;
    if (strcmp(emergency, "None") == 0)
        return NO_EMERGENCY;
    for (i = 0; i < LANES; i++) {
        if (strcmp(emergency, lanes[i].name) == 0)
            return i;
    }
    return -2;
}

/* One allocation unit is two green seconds (one vehicle service).
   Give every approach its guaranteed minimum first. Then allocate
   one unit at a time to the largest demand / (allocated + 1) ratio.
   An approach whose forecast demand is covered receives no extra
   units while another approach still needs them. */
void calculateTimers(Lane lanes[], int queue[], int emergencyIndex)
{
    int units[LANES];
    int demand[LANES];
    int left = TOTAL_CYCLE / SERVICE_SECONDS;
    int i;

    for (i = 0; i < LANES; i++) {
        demand[i] = queue[i] + lanes[i].arrivals;
        units[i] = MIN_GREEN / SERVICE_SECONDS;
        if (i == emergencyIndex)
            units[i] = EMERGENCY_GREEN / SERVICE_SECONDS;
        left -= units[i];
    }
    while (left > 0) {
        int best = -1;
        double bestScore = -1.0;
        for (i = 0; i < LANES; i++) {
            if (i != emergencyIndex && units[i] < demand[i]) {
                double score = (double)demand[i] / (units[i] + 1);
                if (score > bestScore) {
                    bestScore = score;
                    best = i;
                }
            }
        }
        /* If all forecast demand is covered, share surplus units.
           The cycle remains exactly 120 seconds, even when empty. */
        if (best == -1) {
            for (i = 0; i < LANES; i++) {
                if (i != emergencyIndex &&
                    (best == -1 || units[i] < units[best]))
                    best = i;
            }
        }
        units[best]++;
        left--;
    }
    for (i = 0; i < LANES; i++) {
        Lane *lane = &lanes[i];
        lane->greenTime = units[i] * SERVICE_SECONDS;
        lane->redTime = TOTAL_CYCLE - lane->greenTime;
    }
}

/* Choose the largest current queue first, with N/E/S/W tie order.
   Every approach appears exactly once. Fixed timing keeps N/E/S/W.
   Emergency mode takes precedence over queue order. */
void buildSchedule(Lane lanes[], int queue[], int emergencyIndex, int fixed,
                   int start, Phase phases[])
{
    int order[LANES] = {0, 2, 1, 3};
    int used[LANES] = {0, 0, 0, 0};
    int position;
    int i;
    for (position = 0; position < LANES; position++) {
        int best = -1;
        if (fixed) {
            best = order[position];
        } else if (position == 0 && emergencyIndex >= 0) {
            best = emergencyIndex;
        } else {
            for (i = 0; i < LANES; i++) {
                int candidate = order[i];
                if (!used[candidate] &&
                    (best == -1 || queue[candidate] > queue[best]))
                    best = candidate;
            }
        }
        used[best] = 1;
        phases[position].lane = best;
        phases[position].start = start;
        if (fixed)
            phases[position].duration = TOTAL_CYCLE / LANES;
        else
            phases[position].duration = lanes[best].greenTime;
        start += phases[position].duration;
    }
}

/* Evenly spread an integer number of arrivals across a cycle.
   This is identical for both methods, not random or sensor data.
   second is 0..119. For 12 arrivals, one appears every 10 seconds. */
int arrivingVehicles(int rate, int second)
{
    return rate * (second + 1) / TOTAL_CYCLE -
           rate * second / TOTAL_CYCLE;
}

/* Recalculate adaptive timings at each cycle boundary using its
   remaining queues and the known scenario arrival rates. Fixed
   timings never change. One emergency override lasts one cycle. */
void simulateTraffic(TrafficReport *report, Simulation *sim, int fixed)
{
    int cycle;
    int i;
    int t;
    int duration = report->cycles * TOTAL_CYCLE;
    sim->totalServed = 0;
    sim->totalRemaining = 0;
    sim->totalWaiting = 0;
    sim->totalUnusedGreen = 0;
    sim->averageWait = 0.0;
    for (i = 0; i < LANES; i++) {
        sim->queues[0][i] = report->lanes[i].vehicles;
        sim->results[i].served = 0;
        sim->results[i].remaining = 0;
        sim->results[i].waitingSeconds = 0;
        sim->results[i].unusedGreen = 0;
    }
    for (cycle = 0; cycle < report->cycles; cycle++) {
        int start = cycle * TOTAL_CYCLE;
        int emergency = NO_EMERGENCY;
        int phaseIndex = 0;
        int remaining = 0;
        if (!fixed && cycle == 0)
            emergency = report->emergencyIndex;
        if (!fixed)
            calculateTimers(report->lanes, sim->queues[start], emergency);
        buildSchedule(report->lanes, sim->queues[start], emergency, fixed,
                      start, sim->phases[cycle]);
        for (t = start; t < start + TOTAL_CYCLE; t++) {
            int active;
            int greenElapsed;
            Phase *phase = &sim->phases[cycle][phaseIndex];
            if (t == phase->start + phase->duration) {
                phaseIndex++;
                phase = &sim->phases[cycle][phaseIndex];
            }
            active = phase->lane;
            sim->activeLane[t] = active;
            greenElapsed = t - phase->start + 1;
            /* Add this second's arrivals before counting waiting.
               The next row contains queues after any departure. */
            for (i = 0; i < LANES; i++) {
                int arriving = arrivingVehicles(report->lanes[i].arrivals, t - start);
                sim->queues[t + 1][i] = sim->queues[t][i] + arriving;
                sim->results[i].waitingSeconds += sim->queues[t + 1][i];
            }
            if (sim->queues[t + 1][active] == 0) {
                sim->results[active].unusedGreen++;
            } else if (greenElapsed % SERVICE_SECONDS == 0) {
                sim->queues[t + 1][active]--;
                sim->results[active].served++;
                sim->totalServed++;
            }
        }
        for (i = 0; i < LANES; i++)
            remaining += sim->queues[start + TOTAL_CYCLE][i];
        sim->servedByCycle[cycle] = sim->totalServed;
        sim->remainingByCycle[cycle] = remaining;
    }
    for (i = 0; i < LANES; i++) {
        LaneResult *result = &sim->results[i];
        result->remaining = sim->queues[duration][i];
        sim->totalRemaining += result->remaining;
        sim->totalWaiting += result->waitingSeconds;
        sim->totalUnusedGreen += result->unusedGreen;
    }
    if (report->totalDemand > 0)
        sim->averageWait = (double)sim->totalWaiting / report->totalDemand;
}

void recordHistory(Lane lanes[], int history[LANES][SLOTS], int slot)
{
    int i;
    if (slot >= 0 && slot < SLOTS) {
        for (i = 0; i < LANES; i++)
            history[i][slot] = lanes[i].vehicles;
    }
}

void analyzeHistory(TrafficReport *report)
{
    int i;
    int j;
    int highest = -1;
    report->busiestSlot = NO_SNAPSHOT;
    for (j = 0; j < SLOTS; j++) {
        int sum = 0;
        int complete = 1;
        for (i = 0; i < LANES; i++) {
            if (report->history[i][j] == NO_SNAPSHOT)
                complete = 0;
            else
                sum += report->history[i][j];
        }
        if (complete) {
            report->slotTotals[j] = sum;
            if (sum > highest) {
                highest = sum;
                report->busiestSlot = j;
            }
        } else {
            report->slotTotals[j] = NO_SNAPSHOT;
        }
    }
}

void analyzeTraffic(TrafficReport *report, int recordSlot)
{
    int i;
    report->totalVehicles = 0;
    report->totalDemand = 0;
    report->busiestLane = 0;
    for (i = 0; i < LANES; i++) {
        Lane *lane = &report->lanes[i];
        report->totalVehicles += lane->vehicles;
        report->totalDemand += lane->vehicles + report->cycles * lane->arrivals;
        if (lane->vehicles > report->lanes[report->busiestLane].vehicles)
            report->busiestLane = i;
        if (lane->vehicles >= 60)
            lane->congestion = 2;
        else if (lane->vehicles >= 25)
            lane->congestion = 1;
        else
            lane->congestion = 0;
    }
    simulateTraffic(report, &report->adaptive, 0);
    simulateTraffic(report, &report->fixed, 1);
    /* Expose the first cycle allocation in the initial summary. */
    for (i = 0; i < LANES; i++) {
        Phase *phase = &report->adaptive.phases[0][i];
        report->lanes[phase->lane].greenTime = phase->duration;
        report->lanes[phase->lane].redTime = TOTAL_CYCLE - phase->duration;
    }
    recordHistory(report->lanes, report->history, recordSlot);
    analyzeHistory(report);
}
