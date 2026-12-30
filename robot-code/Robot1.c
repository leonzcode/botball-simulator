#include <kipr/wombat.h>
#include <stdio.h>

#define HALF_TRACK 4.2
#define RIGHT 0        // motors
#define LEFT 1
#define RIGHT_EYE 0    // line sensors
#define LEFT_EYE 1
#define BLACK 1500
#define TICKS_PER_INCH 129.3
#define COAST 6        // ticks it still rolls while it stops

// the motors are mounted so that negative power rolls forward
void wheels(int left, int right) {
    motor(LEFT, -left);
    motor(RIGHT, -right);
}

// both wheels go the same distance: straight on, or opposite ways to turn on the spot
void roll(double inches, int power, int straight) {
    int sign = inches < 0 ? -1 : 1;
    double goal = fabs(inches) * TICKS_PER_INCH - COAST, done = 0;
    cmpc(LEFT);
    cmpc(RIGHT);
    while (done < goal) {
        int l = abs(gmpc(LEFT)), r = abs(gmpc(RIGHT));
        int p = 16 + (goal - done) / 7, fix = (r - l) / 6;
        done = (l + r) / 2.0;
        if (p > power) p = power;
        wheels(sign * (p + fix), straight ? sign * (p - fix) : -sign * (p - fix));
        msleep(4);
    }
    wheels(0, 0);
    msleep(80);
}

void drive(double inches, int power) {
    roll(inches, power, 1);
}

// degrees to the right; a minus sign turns left
void turn(double degrees, int power) {
    roll(degrees * 3.14159 / 180 * HALF_TRACK, power, 0);
}

// drive to a line across the way (backwards with a minus sign); the wheel whose eye sees it first waits for the other
void square_up(int power) {
    int i, left = 0, right = 0, edge = power < 0 ? -12 : 12;
    while (!left || !right) {
        if (analog(LEFT_EYE) > BLACK) left = 1;
        if (analog(RIGHT_EYE) > BLACK) right = 1;
        wheels(left ? 0 : power, right ? 0 : power);
        msleep(4);
    }
    for (i = 0; i < 120; i++) {
        wheels(analog(LEFT_EYE) < BLACK ? edge : -edge, analog(RIGHT_EYE) < BLACK ? edge : -edge);
        msleep(4);
    }
    wheels(0, 0);
    msleep(40);
}

#define FEED 2         // the motor that lets the drums out, one at a time
#define DRUM 900       // its ticks for one drum
#define ARM 0          // servos
#define FLAPS 1
#define DRUM_EYE 3     // looks at the drum that is next to come out

void arm(int goal) {
    int at = get_servo_position(ARM);
    while (abs(goal - at) > 6) {
        at += at < goal ? 6 : -6;
        set_servo_position(ARM, at);
        msleep(10);
    }
    msleep(200);
}

void flaps(int position) {
    set_servo_position(FLAPS, position);
    msleep(500);
}

int is_pink(void) {
    return analog(DRUM_EYE) < 1200;
}

int is_empty(void) {
    return analog(DRUM_EYE) > 2600;
}

// the eighth drum has no room to roll on, so it stays under the eye
void wait_until_full(double latest) {
    int still = 0;
    while (still < 150 && seconds() < latest) {
        if (is_empty()) still = 0;
        else still++;
        msleep(10);
    }
}

#define LIFT 99.5     // seconds into the match; by then the other robot has passed behind

int main(void) {
    int n, pink = 1, turned = 0;
    double start;
    enable_servos();
    arm(400);
    flaps(1500);
    wait_for_light(2);
    start = seconds();
    shut_down_in(119.5);

    printf("to the drum lane\n");
    drive(9, 90);
    square_up(50);
    drive(10.85, 70);
    printf("trough down, waiting for eight drums\n");
    arm(929);
    wait_until_full(start + 63);

    while (seconds() < start + LIFT) msleep(20);

    printf("lift them out\n");
    flaps(600);
    arm(400);
    drive(-14, 100);

    // pink comes out facing the middle of the board, blue facing right
    for (n = 0; n < 8 && !is_empty() && seconds() < start + 115.5; n++) {
        pink = is_pink();
        if (!pink && !turned) turn(90, 90);
        if (pink && turned) turn(-90, 90);
        turned = !pink;
        printf("%d: %s\n", n + 1, pink ? "pink" : "blue");
        mrp(FEED, 1500, DRUM);
        bmd(FEED);
        msleep(200);
    }

    printf("back to the start box\n");
    if (turned) turn(-90, 90);
    drive(-12, 100);
    return 0;
}
