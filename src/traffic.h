#ifndef TRAFFIC_H
#define TRAFFIC_H

/* Fixed arrays and integer model parameters. No heap allocation. */
#define LANES 4
#define SLOTS 3
#define TOTAL_CYCLE 120
#define MIN_GREEN 10
#define EMERGENCY_GREEN 60
#define MAX_VEHICLES 999
#define MAX_ARRIVALS 60
#define MAX_CYCLES 10
#define MAX_SECONDS (MAX_CYCLES * TOTAL_CYCLE)
#define SERVICE_SECONDS 2
#define NO_EMERGENCY -1
#define NO_SNAPSHOT -1

typedef struct {
    char name[10];
    int vehicles;
    int arrivals;
    int greenTime;
    int redTime;
    int congestion; /* 0 light, 1 moderate, 2 heavy */
} Lane;

typedef struct {
    int lane;
    int start;
    int duration;
} Phase;

typedef struct {
    int served;
    int remaining;
    int waitingSeconds;
    int unusedGreen;
} LaneResult;

typedef struct {
    Phase phases[MAX_CYCLES][LANES];
    int queues[MAX_SECONDS + 1][LANES];
    int activeLane[MAX_SECONDS];
    LaneResult results[LANES];
    int servedByCycle[MAX_CYCLES];
    int remainingByCycle[MAX_CYCLES];
    int totalServed;
    int totalRemaining;
    int totalWaiting;
    int totalUnusedGreen;
    double averageWait;
} Simulation;

typedef struct {
    Lane lanes[LANES];
    int history[LANES][SLOTS];
    int slotTotals[SLOTS];
    int busiestSlot;
    int totalVehicles;
    int totalDemand;
    int busiestLane;
    int emergencyIndex;
    int cycles;
    Simulation adaptive;
    Simulation fixed;
} TrafficReport;

void initializeLanes(Lane lanes[]);
int findEmergencyLane(Lane lanes[], char emergency[]);
void calculateTimers(Lane lanes[], int queue[], int emergencyIndex);
void buildSchedule(Lane lanes[], int queue[], int emergencyIndex, int fixed,
                   int start, Phase phases[]);
int arrivingVehicles(int rate, int second);
void simulateTraffic(TrafficReport *report, Simulation *sim, int fixed);
void recordHistory(Lane lanes[], int history[LANES][SLOTS], int slot);
void analyzeHistory(TrafficReport *report);
void analyzeTraffic(TrafficReport *report, int recordSlot);

#endif
