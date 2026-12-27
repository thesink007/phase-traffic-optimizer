#include <stdio.h>
#include "../src/traffic.h"

static int failures = 0;
static void check(int condition, char message[])
{
    if (!condition) {
        failures++;
        if (failures <= 20) printf("FAIL: %s\n", message);
    }
}

static void prepare(TrafficReport *r, int counts[], int arrivals[], int cycles, int emergency)
{
    int i, j;
    initializeLanes(r->lanes);
    r->cycles = cycles;
    r->emergencyIndex = emergency;
    for (i = 0; i < LANES; i++) {
        r->lanes[i].vehicles = counts[i];
        r->lanes[i].arrivals = arrivals[i];
        for (j = 0; j < SLOTS; j++) r->history[i][j] = NO_SNAPSHOT;
    }
    analyzeTraffic(r, NO_SNAPSHOT);
}

static void verify(TrafficReport *r, Simulation *s, int fixed)
{
    int c, i, j, t;
    int departures[LANES] = {0,0,0,0};
    int wait[LANES] = {0,0,0,0};
    int unused[LANES] = {0,0,0,0};
    int duration = r->cycles * TOTAL_CYCLE;
    for (i = 0; i < LANES; i++)
        check(s->queues[0][i] == r->lanes[i].vehicles, "initial queue");
    for (c = 0; c < r->cycles; c++) {
        int next = c * TOTAL_CYCLE;
        int seen[LANES] = {0,0,0,0};
        int served = 0, remaining = 0;
        for (j = 0; j < LANES; j++) {
            Phase *p = &s->phases[c][j];
            check(p->start == next, "continuous phase schedule");
            check(p->lane >= 0 && p->lane < LANES, "valid lane");
            if (p->lane >= 0 && p->lane < LANES) seen[p->lane]++;
            check(p->duration >= MIN_GREEN && p->duration % SERVICE_SECONDS == 0, "even duration and minimum");
            if (fixed) check(p->duration == 30, "fixed green duration");
            if (!fixed && c == 0 && j == 0 && r->emergencyIndex >= 0)
                check(p->lane == r->emergencyIndex && p->duration == 60, "first-cycle emergency priority");
            for (t = p->start; t < p->start + p->duration; t++) {
                check(s->activeLane[t] == p->lane, "one active approach");
                for (i = 0; i < LANES; i++) {
                    int before = s->queues[t][i] + arrivingVehicles(r->lanes[i].arrivals, t % TOTAL_CYCLE);
                    int departure = before - s->queues[t+1][i];
                    int expected = 0;
                    wait[i] += before;
                    if (i == p->lane && before > 0 && (t-p->start+1) % SERVICE_SECONDS == 0) expected = 1;
                    if (i == p->lane && before == 0) unused[i]++;
                    check(departure == expected && s->queues[t+1][i] >= 0, "arrival/service and nonnegative queue");
                    departures[i] += departure;
                }
            }
            next += p->duration;
        }
        check(next == (c+1)*TOTAL_CYCLE, "exact 120-second budget");
        for (i = 0; i < LANES; i++) {
            check(seen[i] == 1, "every lane served once per cycle");
            served += departures[i];
            remaining += s->queues[next][i];
        }
        check(served == s->servedByCycle[c] && remaining == s->remainingByCycle[c], "cycle totals");
    }
    for (i = 0; i < LANES; i++) {
        check(s->results[i].served == departures[i], "served count");
        check(s->results[i].waitingSeconds == wait[i], "waiting seconds");
        check(s->results[i].unusedGreen == unused[i], "unused green");
        check(s->results[i].remaining == s->queues[duration][i], "final queue");
        check(s->results[i].served + s->results[i].remaining == r->lanes[i].vehicles + r->cycles * r->lanes[i].arrivals, "lane conservation");
    }
    check(s->totalServed + s->totalRemaining == r->totalDemand, "total conservation");
    check(s->totalServed <= duration / SERVICE_SECONDS, "capacity limit");
    check(s->totalWaiting == wait[0]+wait[1]+wait[2]+wait[3], "total waiting");
    if (r->totalDemand == 0) check(s->averageWait == 0, "zero demand mean");
}

int main(void)
{
    TrafficReport r;
    int counts[6][LANES] = {{0,0,0,0},{40,40,40,40},{100,0,0,0},{68,15,100,55},{1,2,3,4},{999,999,999,999}};
    int rates[6][LANES] = {{0,0,0,0},{12,12,12,12},{18,2,14,1},{0,0,0,0},{2,1,2,1},{60,60,60,60}};
    int n, e, c, i, rate, t;
    for (n = 0; n < 6; n++) {
        for (e = -1; e < LANES; e++) {
            for (c = 1; c <= 10; c += 9) {
                prepare(&r, counts[n], rates[n], c, e);
                verify(&r, &r.adaptive, 0);
                verify(&r, &r.fixed, 1);
            }
        }
    }
    for (rate = 0; rate <= MAX_ARRIVALS; rate++) {
        int sum = 0;
        for (t = 0; t < TOTAL_CYCLE; t++) sum += arrivingVehicles(rate,t);
        check(sum == rate, "exact evenly spaced arrivals");
    }
    prepare(&r, counts[2], rates[2], 5, NO_EMERGENCY);
    check(r.adaptive.totalServed == 261 && r.fixed.totalServed == 152, "uneven multi-cycle reference");
    check(r.adaptive.totalRemaining == 14 && r.fixed.totalRemaining == 123, "uneven final queues");
    prepare(&r, counts[3], rates[3], 1, NO_EMERGENCY);
    check(r.adaptive.totalServed == 60 && r.fixed.totalServed == 60, "saturated capacity tie");
    prepare(&r, counts[1], rates[0], 1, NO_EMERGENCY);
    for (i = 0; i < LANES; i++) check(r.lanes[i].greenTime == 30, "balanced first cycle");
    check(r.adaptive.totalWaiting == r.fixed.totalWaiting, "balanced comparison tie");
    prepare(&r, counts[0], rates[0], 1, NO_EMERGENCY);
    check(r.adaptive.totalUnusedGreen == 120, "empty cycle");
    recordHistory(r.lanes,r.history,0); analyzeHistory(&r);
    check(r.slotTotals[0] == 0 && r.busiestSlot == 0, "recorded zero");
    for (i=0;i<LANES;i++) r.lanes[i].vehicles=40;
    recordHistory(r.lanes,r.history,2); analyzeHistory(&r);
    check(r.slotTotals[2] == 160 && r.busiestSlot == 2, "history peak");
    check(findEmergencyLane(r.lanes,"West")==3 && findEmergencyLane(r.lanes,"None")==-1 && findEmergencyLane(r.lanes,"Bad")==-2,"string lookup");
    if (failures) {printf("%d checks failed.\n",failures);return 1;}
    printf("PASS: 60 multi-cycle timing/arrival/priority scenarios, queue accounting and history.\n");
    return 0;
}
