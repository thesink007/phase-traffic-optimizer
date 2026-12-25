/*
 * PHASE - Adaptive 4-Way Traffic Signal Optimizer
 * First-semester Programming in C: Modules 1 to 5
 *
 * Input from standard input:
 *   four vehicle counts, emergency lane name, and a 4 x 3 traffic log
 * Output to standard output:
 *   cycle information, four lane timings, and the 4 x 3 traffic log
 *
 * The whole program uses fixed-size arrays. It performs no file I/O,
 * dynamic allocation, or networking. The Node.js server handles the website.
 */

#include <stdio.h>
#include <string.h>

#define LANES 4
#define SLOTS 3
#define TOTAL_CYCLE 120
#define MIN_GREEN 10
#define EMERGENCY_GREEN 60
#define MAX_VEHICLES 999

typedef struct {
    char name[10];
    int vehicles;
    int greenTime;
    int redTime;
} Lane;

void initializeLanes(Lane lanes[]);
int readInputs(Lane lanes[], int history[LANES][SLOTS], char emergency[]);
int findEmergencyLane(Lane lanes[], char emergency[]);
void calculateTimers(Lane *lanes, int emergencyIndex);
void printResults(Lane lanes[], int history[LANES][SLOTS], int emergencyIndex);

int main(void)
{
    Lane lanes[LANES];
    int history[LANES][SLOTS];
    char emergency[10];
    int emergencyIndex;

    initializeLanes(lanes);

    if (readInputs(lanes, history, emergency) == 0) {
        printf("ERROR Invalid traffic input.\n");
        return 1;
    }

    emergencyIndex = findEmergencyLane(lanes, emergency);
    if (emergencyIndex == -2) {
        printf("ERROR Unknown emergency lane.\n");
        return 1;
    }

    calculateTimers(lanes, emergencyIndex);
    printResults(lanes, history, emergencyIndex);
    return 0;
}

/* Assign the four fixed lane names and starting signal durations. */
void initializeLanes(Lane lanes[])
{
    int i;

    strcpy(lanes[0].name, "North");
    strcpy(lanes[1].name, "South");
    strcpy(lanes[2].name, "East");
    strcpy(lanes[3].name, "West");

    for (i = 0; i < LANES; i++) {
        lanes[i].vehicles = 0;
        lanes[i].greenTime = 30;
        lanes[i].redTime = 90;
    }
}

/* Read the current four counts, emergency lane, and three snapshots. */
int readInputs(Lane lanes[], int history[LANES][SLOTS], char emergency[])
{
    int i;
    int j;

    for (i = 0; i < LANES; i++) {
        if (scanf("%d", &lanes[i].vehicles) != 1) {
            return 0;
        }
        if (lanes[i].vehicles < 0 || lanes[i].vehicles > MAX_VEHICLES) {
            return 0;
        }
    }

    if (scanf("%9s", emergency) != 1) {
        return 0;
    }

    for (i = 0; i < LANES; i++) {
        for (j = 0; j < SLOTS; j++) {
            if (scanf("%d", &history[i][j]) != 1) {
                return 0;
            }
            if (history[i][j] < 0 || history[i][j] > MAX_VEHICLES) {
                return 0;
            }
        }
    }
    return 1;
}

/* "None" means ordinary operation; otherwise match the lane name. */
int findEmergencyLane(Lane lanes[], char emergency[])
{
    int i;

    if (strcmp(emergency, "None") == 0) {
        return -1;
    }
    for (i = 0; i < LANES; i++) {
        if (strcmp(emergency, lanes[i].name) == 0) {
            return i;
        }
    }
    return -2;
}

/*
 * Every lane gets at least 10 seconds of green.
 * Ordinary: divide the remaining 80 seconds by traffic volume.
 * Emergency: priority lane gets 60 seconds; the others divide 60.
 * Integer remainders go to the busiest eligible lane. Therefore all
 * allocated green times always add up to exactly 120 seconds.
 */
void calculateTimers(Lane *lanes, int emergencyIndex)
{
    int i;
    int totalVehicles = 0;
    int available;
    int assigned = 0;
    int busiest = -1;
    int highestCount = -1;

    if (emergencyIndex == -1) {
        available = TOTAL_CYCLE - LANES * MIN_GREEN;
    } else {
        available = TOTAL_CYCLE - EMERGENCY_GREEN
                    - (LANES - 1) * MIN_GREEN;
    }

    for (i = 0; i < LANES; i++) {
        (lanes + i)->greenTime = MIN_GREEN;

        if (i == emergencyIndex) {
            (lanes + i)->greenTime = EMERGENCY_GREEN;
        } else {
            totalVehicles += (lanes + i)->vehicles;
            if ((lanes + i)->vehicles > highestCount) {
                highestCount = (lanes + i)->vehicles;
                busiest = i;
            }
        }
    }

    /* When there is no traffic, split the remaining seconds evenly. */
    for (i = 0; i < LANES; i++) {
        int extra = 0;

        if (i != emergencyIndex) {
            if (totalVehicles == 0) {
                if (emergencyIndex == -1) {
                    extra = available / LANES;
                } else {
                    extra = available / (LANES - 1);
                }
            } else {
                extra = (available * (lanes + i)->vehicles) / totalVehicles;
            }

            (lanes + i)->greenTime += extra;
            assigned += extra;
        }
    }

    /* Give any unassigned integer seconds to the busiest eligible lane. */
    if (busiest != -1) {
        (lanes + busiest)->greenTime += available - assigned;
    }

    for (i = 0; i < LANES; i++) {
        (lanes + i)->redTime = TOTAL_CYCLE - (lanes + i)->greenTime;
    }
}

/* A predictable text format that the Node.js server converts to JSON. */
void printResults(Lane lanes[], int history[LANES][SLOTS], int emergencyIndex)
{
    int i;
    int j;

    printf("OK %d %d\n", TOTAL_CYCLE, emergencyIndex);
    for (i = 0; i < LANES; i++) {
        printf("%s %d %d %d\n", lanes[i].name,
               lanes[i].vehicles, lanes[i].greenTime, lanes[i].redTime);
    }
    for (i = 0; i < LANES; i++) {
        for (j = 0; j < SLOTS; j++) {
            printf("%d", history[i][j]);
            if (j < SLOTS - 1) {
                printf(" ");
            }
        }
        printf("\n");
    }
}
