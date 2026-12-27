/* PHASE: console menu and web input/output.
   Both interfaces call the same traffic engine in traffic.c. */
#include <stdio.h>
#include "traffic.h"

/* Web interface: read validated inputs and send result rows to Node.js. */

static int readInputs(TrafficReport *report, char emergency[], int *recordSlot)
{
    int i;
    int j;
    for (i = 0; i < LANES; i++) {
        if (scanf("%d", &report->lanes[i].vehicles) != 1)
            return 0;
        if (report->lanes[i].vehicles < 0 || report->lanes[i].vehicles > MAX_VEHICLES)
            return 0;
    }
    for (i = 0; i < LANES; i++) {
        if (scanf("%d", &report->lanes[i].arrivals) != 1)
            return 0;
        if (report->lanes[i].arrivals < 0 || report->lanes[i].arrivals > MAX_ARRIVALS)
            return 0;
    }
    if (scanf("%d %9s", &report->cycles, emergency) != 2)
        return 0;
    if (report->cycles < 1 || report->cycles > MAX_CYCLES)
        return 0;
    for (i = 0; i < LANES; i++) {
        for (j = 0; j < SLOTS; j++) {
            if (scanf("%d", &report->history[i][j]) != 1)
                return 0;
            if (report->history[i][j] < NO_SNAPSHOT || report->history[i][j] > MAX_VEHICLES)
                return 0;
        }
    }
    if (scanf("%d", recordSlot) != 1)
        return 0;
    return *recordSlot >= NO_SNAPSHOT && *recordSlot < SLOTS;
}

static void printSummary(Simulation *sim)
{
    int i;
    printf("%d %d %d %.2f %d\n", sim->totalServed, sim->totalRemaining,
           sim->totalWaiting, sim->averageWait, sim->totalUnusedGreen);
    for (i = 0; i < LANES; i++) {
        LaneResult *result = &sim->results[i];
        printf("%d %d %d %d\n", result->served, result->remaining,
               result->waitingSeconds, result->unusedGreen);
    }
}

static void printResults(TrafficReport *report)
{
    int i;
    int j;
    int t;
    int duration = report->cycles * TOTAL_CYCLE;
    printf("OK %d %d %d %d %d %d\n", TOTAL_CYCLE, report->emergencyIndex,
           report->totalVehicles, report->busiestLane, report->cycles, report->totalDemand);
    for (i = 0; i < LANES; i++) {
        Lane *lane = &report->lanes[i];
        printf("%s %d %d %d %d %d\n", lane->name, lane->vehicles,
               lane->greenTime, lane->redTime, lane->congestion, lane->arrivals);
    }
    for (i = 0; i < LANES; i++) {
        for (j = 0; j < SLOTS; j++)
            printf("%d ", report->history[i][j]);
        printf("\n");
    }
    printf("%d %d %d %d\n", report->slotTotals[0], report->slotTotals[1],
           report->slotTotals[2], report->busiestSlot);
    printSummary(&report->adaptive);
    printSummary(&report->fixed);
    for (i = 0; i < report->cycles; i++) {
        for (j = 0; j < LANES; j++) {
            Phase *phase = &report->adaptive.phases[i][j];
            printf("%d %d %d\n", phase->lane, phase->start, phase->duration);
        }
        printf("%d %d %d %d\n", report->adaptive.servedByCycle[i],
               report->fixed.servedByCycle[i], report->adaptive.remainingByCycle[i],
               report->fixed.remainingByCycle[i]);
    }
    /* Each row is the adaptive timeline, for animation and scrubbing. */
    for (t = 0; t <= duration; t++) {
        int active = NO_EMERGENCY;
        if (t < duration)
            active = report->adaptive.activeLane[t];
        printf("%d", active);
        for (i = 0; i < LANES; i++)
            printf(" %d", report->adaptive.queues[t][i]);
        printf("\n");
    }
}

/* Console interface: read a whole number within a small range.
   Invalid input is discarded before asking again. */
static int readNumber(const char prompt[], int low, int high, int *value)
{
    int status, ch, valid;
    do {
        printf("%s (%d-%d): ", prompt, low, high);
        /* Four characters are sufficient for every permitted number. */
        status = scanf("%4d", value);
        if (status == EOF)
            return 0;
        valid = (status == 1);
        /* Reject extra characters and clear the rest of the input line. */
        while ((ch = getchar()) != '\n' && ch != EOF) {
            if (ch != ' ' && ch != '\t' && ch != '\r')
                valid = 0;
        }
        if (valid && *value >= low && *value <= high)
            return 1;
        printf("Please enter a whole number in the given range.\n");
    } while (ch != EOF);
    return 0;
}

static void setDefault(TrafficReport *report)
{
    int counts[LANES] = {80, 4, 55, 2};
    int arrivals[LANES] = {18, 2, 14, 1};
    int i, j;
    initializeLanes(report->lanes);
    for (i = 0; i < LANES; i++) {
        report->lanes[i].vehicles = counts[i];
        report->lanes[i].arrivals = arrivals[i];
        for (j = 0; j < SLOTS; j++)
            report->history[i][j] = NO_SNAPSHOT;
    }
    report->cycles = 5;
    report->emergencyIndex = NO_EMERGENCY;
}

static int enterScenario(TrafficReport *report)
{
    int i, priority;
    for (i = 0; i < LANES; i++) {
        printf("\n%s\n", report->lanes[i].name);
        if (!readNumber("Initial vehicles", 0, MAX_VEHICLES,
                        &report->lanes[i].vehicles))
            return 0;
        if (!readNumber("Arrivals per cycle", 0, MAX_ARRIVALS,
                        &report->lanes[i].arrivals))
            return 0;
    }
    if (!readNumber("Number of cycles", 1, MAX_CYCLES, &report->cycles))
        return 0;
    printf("Emergency: 0 None, 1 North, 2 South, 3 East, 4 West\n");
    if (!readNumber("Emergency approach", 0, LANES, &priority))
        return 0;
    report->emergencyIndex = priority - 1;
    return 1;
}

static void showComparison(TrafficReport *report)
{
    Simulation *a = &report->adaptive;
    Simulation *f = &report->fixed;
    int i;
    analyzeTraffic(report, NO_SNAPSHOT);
    printf("\n%d cycles | %d vehicles introduced\n", report->cycles, report->totalDemand);
    printf("%-24s %12s %12s\n", "Metric", "Adaptive", "Fixed");
    printf("%-24s %12d %12d\n", "Vehicles served", a->totalServed, f->totalServed);
    printf("%-24s %12d %12d\n", "Vehicles remaining", a->totalRemaining, f->totalRemaining);
    printf("%-24s %12.2f %12.2f\n", "Mean queued time (s)", a->averageWait, f->averageWait);
    printf("%-24s %12d %12d\n", "Unused green (s)", a->totalUnusedGreen, f->totalUnusedGreen);
    printf("\nFirst adaptive cycle (seconds) and final queues:\n");
    printf("%-10s %8s %8s %8s %10s\n", "Road", "Initial", "Green", "Red", "Remaining");
    for (i = 0; i < LANES; i++) {
        Lane *lane = &report->lanes[i];
        printf("%-10s %8d %8d %8d %10d\n", lane->name, lane->vehicles,
               lane->greenTime, lane->redTime, a->results[i].remaining);
    }
    printf("\nCumulative departures by cycle:\n");
    printf("%8s %12s %12s\n", "Cycle", "Adaptive", "Fixed");
    for (i = 0; i < report->cycles; i++)
        printf("%8d %12d %12d\n", i + 1, a->servedByCycle[i], f->servedByCycle[i]);
}

static void showHistory(TrafficReport *report)
{
    int i, j;
    char slots[SLOTS][10] = {"Morning", "Afternoon", "Evening"};
    analyzeHistory(report);
    printf("\n%-10s %10s %10s %10s\n", "Road", slots[0], slots[1], slots[2]);
    for (i = 0; i < LANES; i++) {
        printf("%-10s", report->lanes[i].name);
        for (j = 0; j < SLOTS; j++) {
            if (report->history[i][j] == NO_SNAPSHOT)
                printf(" %10s", "-");
            else
                printf(" %10d", report->history[i][j]);
        }
        printf("\n");
    }
    if (report->busiestSlot != NO_SNAPSHOT)
        printf("Busiest recorded slot: %s\n", slots[report->busiestSlot]);
}

static void runConsole(TrafficReport *report)
{
    int choice, slot;
    setDefault(report);
    printf("\nPHASE - Adaptive Traffic Signal Optimizer\n");
    printf("Default: uneven rush, five cycles, no emergency.\n");
    do {
        printf("\n1 Enter custom traffic\n2 Compare adaptive and fixed timing\n");
        printf("3 Record traffic snapshot\n4 Display traffic history\n0 Exit\n");
        if (!readNumber("Choose", 0, 4, &choice))
            return;
        switch (choice) {
        case 1:
            if (!enterScenario(report)) return;
            break;
        case 2:
            showComparison(report);
            break;
        case 3:
            printf("1 Morning, 2 Afternoon, 3 Evening\n");
            if (!readNumber("Record slot", 1, SLOTS, &slot)) return;
            recordHistory(report->lanes, report->history, slot - 1);
            printf("Snapshot recorded.\n");
            break;
        case 4:
            showHistory(report);
            break;
        }
    } while (choice != 0);
}

int main(void)
{
    TrafficReport report;
    char emergency[10];
    int mode, recordSlot, ch;
    /* The web bridge reads stdout only, so this prompt goes to stderr. */
    fprintf(stderr, "PHASE: enter 1 for terminal, 2 for web mode: ");
    if (scanf("%d", &mode) != 1)
        return 1;
    if (mode == 1) {
        while ((ch = getchar()) != '\n' && ch != EOF) { }
        runConsole(&report);
        return 0;
    }
    if (mode != 2) {
        printf("ERROR Invalid mode.\n");
        return 1;
    }
    initializeLanes(report.lanes);
    if (!readInputs(&report, emergency, &recordSlot)) {
        printf("ERROR Invalid traffic input.\n");
        return 1;
    }
    report.emergencyIndex = findEmergencyLane(report.lanes, emergency);
    if (report.emergencyIndex == -2) {
        printf("ERROR Unknown emergency lane.\n");
        return 1;
    }
    analyzeTraffic(&report, recordSlot);
    printResults(&report);
    return 0;
}
