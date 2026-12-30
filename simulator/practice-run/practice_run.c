#include <kipr/wombat.h>
#include <stdio.h>

#define HALF_TRACK 3.8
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

// which way it faces, kept by the gyro all the time: 90 towards the middle, 0 right, 180 left; it counts on past 360
double facing = 187;

void watch_gyro(void) {
    double last = seconds(), now;
    while (1) {
        msleep(3);
        now = seconds();
        facing += gyro_z() / 8.19 * (now - last);
        last = now;
    }
}

// turn on the spot until it faces that way
void face(double way, int power) {
    double off = way - facing;
    while (fabs(off) > 0.7) {
        int p = 12 + fabs(off) * 1.6;
        if (p > power) p = power;
        wheels(off > 0 ? -p : p, off > 0 ? p : -p);
        msleep(4);
        off = way - facing;
    }
    wheels(0, 0);
    msleep(60);
}

// round a bend to the left until it faces that way; the radius is to the middle of the robot
void bend(double way, double radius, int power) {
    double part = (radius - HALF_TRACK) / (radius + HALF_TRACK);
    while (facing < way) {
        int p = 24 + (way - facing) * 2;
        if (p > power) p = power;
        wheels(p * part, p);
        msleep(4);
    }
    wheels(0, 0);
    msleep(40);
}

#define RIGHT_CLAW 1   // servos
#define LEFT_CLAW 2

int left_now = 20, right_now = 20;

// degrees that each claw stands open; a minus sign pushes past the middle
void claws(int left, int right, int slow) {
    while (left_now != left || right_now != right) {
        if (left_now < left) left_now++;
        if (left_now > left) left_now--;
        if (right_now < right) right_now++;
        if (right_now > right) right_now--;
        set_servo_position(LEFT_CLAW, 1700 - left_now * 11.37);
        set_servo_position(RIGHT_CLAW, 300 + right_now * 11.37);
        msleep(slow);
    }
}

// both eyes look beside the line; the one that sees it says which way to turn
void follow(double inches, int power) {
    cmpc(LEFT);
    cmpc(RIGHT);
    while (abs(gmpc(LEFT)) + abs(gmpc(RIGHT)) < inches * 2 * TICKS_PER_INCH) {
        int left = analog(LEFT_EYE) > BLACK, right = analog(RIGHT_EYE) > BLACK;
        wheels(left ? power * 0.6 : power, right ? power * 0.6 : power);
        msleep(4);
    }
}

double start;

void until(double t) {
    while (seconds() < start + t) msleep(5);
}

// turn left until it faces that way, with a speed for each wheel
void swing(double way, int left, int right) {
    while (facing < way) {
        wheels(left, right);
        msleep(4);
    }
    wheels(0, 0);
    msleep(40);
}

int main(void) {
    enable_servos();
    claws(0, 0, 2);
    start = seconds();
    thread_start(thread_create(watch_gyro));
    until(1.6);

    printf("turn left, away from the edge\n");
    swing(264, -5, 36);
    drive(3.8, 28);
    until(5.4);
    printf("back the left wheel up to face the ramp\n");
    swing(321, -42, 0);
    drive(12, 38);
    printf("line up\n");
    until(10);
    swing(348, 20, 36);
    printf("follow the line up\n");
    follow(17.5, 32);
    wheels(0, 0);
    until(17.9);

    printf("left claw knocks the red cube off\n");
    claws(118, 0, 2);
    swing(366, -30, 30);
    until(18.9);
    printf("sweep the deck\n");
    follow(13, 50);
    follow(20.5, 29);
    wheels(0, 0);
    msleep(1000);
    return 0;
}
