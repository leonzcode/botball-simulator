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
double facing = 90;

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

#define LEAVE 52        // seconds into the match before it goes across

int main(void) {
    double start;
    enable_servos();
    claws(20, 20, 2);
    wait_for_light(2);
    start = seconds();
    shut_down_in(119);
    thread_start(thread_create(watch_gyro));
    msleep(1200);          // the other robot leaves first

    printf("two orange poms, left claw\n");
    claws(45, 38, 4);
    face(84, 40);
    drive(2.4, 50);
    claws(45, 46, 6);
    drive(2.0, 50);
    claws(45, 72, 5);
    drive(2.0, 40);
    claws(45, -24, 10);
    claws(45, 0, 6);
    face(76, 40);
    drive(8, 60);
    claws(10, 0, 10);
    drive(3.5, 50);
    face(-7, 40);
    drive(-7.3, 40);
    printf("waiting beside the other two\n");
    while (seconds() < start + LEAVE) msleep(20);

    printf("two more, right claw\n");
    claws(10, 32, 5);
    drive(8.7, 40);
    face(-6, 30);
    drive(7.5, 40);
    claws(3, 3, 8);

    printf("across to the right side\n");
    face(47, 60);
    drive(7.5, 80);
    face(1, 60);
    drive(21, 90);         // its left side carries the cone along to the other one
    square_up(50);
    facing = 0;            // the line says so, whatever the gyro has gathered
    drive(-7, 80);
    face(-28, 60);
    drive(11, 80);
    face(0, 60);
    drive(9.5, 90);
    printf("left pair down\n");
    claws(50, -12, 6);
    drive(-10, 60);
    claws(0, -12, 2);
    face(51, 60);
    drive(15.5, 80);
    printf("right pair down\n");
    claws(0, 45, 6);
    drive(-11, 90);
    claws(-8, 0, 2);

    printf("back for the blue ones\n");
    face(188, 80);
    drive(11, 90);
    square_up(50);
    facing = 180;
    face(155, 50);
    claws(40, 60, 3);
    drive(17.5, 60);
    claws(0, 0, 8);

    printf("blue poms down\n");
    face(360, 70);
    drive(14, 70);
    claws(45, 0, 5);
    drive(-5, 70);
    claws(0, 0, 2);
    face(340, 50);
    drive(7, 70);
    claws(0, 45, 5);
    drive(-9, 90);
    claws(-6, -6, 2);

    printf("round to the ramp\n");
    face(196, 90);
    drive(26, 90);
    bend(345, 8, 80);
    printf("up\n");
    follow(19, 80);
    printf("on the deck\n");
    claws(58, 58, 3);
    follow(36, 60);
    wheels(0, 0);
    claws(20, 20, 4);
    drive(5, 80);
    printf("in the upper start box\n");
    return 0;
}
