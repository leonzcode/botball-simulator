import { DRUMS, COMP } from "./match.js?v=7";
const RUN = String.raw`#include <kipr/wombat.h>
#include <stdio.h>
#include <stdbool.h>

int a0White = 1500;
int a1White = 1500;


void stopMotors(void){
    motor(0, 0);
    motor(1, 0);
    msleep(1);
}

void startSequence(void){
    while (analog(2) > 1500){
        printf("%d\n", analog(2));
        msleep(1000);
    }

    shut_down_in(119);
}

void move(int power1, int power2, int time){
    stopMotors();
    motor(0, -power1 - .2);
    motor(1, -power2 - .2);

    msleep(time);
    stopMotors();
}

void lineFollow(int power, int time, int behavior) {
    int tick = 0;

    while (tick < time) {
        int a0Value = analog(0);
        int a1Value = analog(1);

        // Stop when either sensor sees black
        if (behavior == 2) {
            if (a0Value > a0White || a1Value > a1White) {
                stopMotors();
                printf("stop\n");
                return;
            }

            move(power, power, 50);
            tick += 50;
            continue;
        }

        // Intersection
        if (a0Value > a0White && a1Value > a1White) {
            switch (behavior) {
                case -1:
                    move(power, 0, 100);
                    printf("intersection: left\n");
                    break;

                case 0:
                    move(power, power, 100);
                    printf("intersection: forward\n");
                    break;

                case 1:
                    move(0, power, 100);
                    printf("intersection: right\n");
                    break;

                default:
                    stopMotors();
                    printf("invalid intersection behavior\n");
                    return;
            }
        }
        // Correct right
        else if (a0Value > a0White) {
            move(0, power, 100);
            printf("correct right\n");
        }
        // Correct left
        else if (a1Value > a1White) {
            move(power, 0, 100);
            printf("correct left\n");
        }
        // Forward
        else {
            move(power, power, 100);
            printf("forward\n");
        }

        tick += 100;
    }
}

void goUntilSensorSeesBlack(int power, int port) {
    while (analog(port) < a0White) {
        move(power, power, 10);
    }
}

void lineFollowOneSensor(int power, int time, int port, bool flip) {
    int tick = 0;
    int goal_speed_0 = power;
    int goal_speed_1 = power;
    int speed_0 = power;
    int speed_1 = power;

    while (tick < time) {
        if (analog(port) > a0White) {
            // Sensor sees black, turn left
            goal_speed_0 = -2 * power;
            goal_speed_1 = -0.5 * power;
        } else {
            // Sensor sees white, forward
            goal_speed_0 = -0.5 * power;
            goal_speed_1 = -2 * power;
        }

        speed_0 += ((goal_speed_0 - speed_0) / 20);
        speed_1 += ((goal_speed_1 - speed_1) / 20);

        motor(0, round(speed_0));
        motor(1, round(speed_1));

        msleep(1);
        tick += 1;
    }

    stopMotors();
}

void closeClaw(void){
    printf("close");
    enable_servos();
    set_servo_position(2, 2000);
    set_servo_position(1, 0);
    msleep(200);
    disable_servos();
}

void openClaw(void){
    printf("open");
    enable_servos();
    set_servo_position(2, 1800);
    set_servo_position(1, 230);
    msleep(200);
    disable_servos();
}

void RClaw(int pos){
    enable_servos();
    set_servo_position(1, pos);
    msleep(200);
    disable_servos();
}

void LClaw(int pos){
    enable_servos();
    set_servo_position(2, pos);
    msleep(200);
    disable_servos();
}

int main(void){
    //lineFollow(60, 100000, 0);
    //lineFollowOneSensor(60, 2000, 0, (1 == 2));
    // ports 0 go on the right, 1 on left
    //0- right forward, 1- left forward,
    closeClaw();
    msleep(1000);
    RClaw(500);
    move(50, 0, 100);
    move(50, 50, 4000);
    move(-50, -50, 3100);
    closeClaw();
    move(60, -60, 1500);
    LClaw(1800);
    msleep(500);
    closeClaw();
    move(25, 80, 4000);
    LClaw(1000);
    move(-70, -30, 500);
    move(20, 60, 1900);
    closeClaw();
    msleep(2000);
    move(-50, -50, 3000);
    //second part
    RClaw(300);
    move(50, 30, 1000);
    move(30, 20, 500);
    lineFollowOneSensor(60, 1700, 0, (1 == 2));
    LClaw(1200);
    lineFollowOneSensor(60, 300, 0, (1 == 2));
    RClaw(0);
    msleep(200);
    lineFollowOneSensor(60, 3500, 0, (1 == 2));
    LClaw(1000);
    msleep(400);
    move(-60, -60, 2700);
    closeClaw();
    msleep(200);
    move(60, -60, 700);
    move(60, 60, 4000);
    RClaw(1200);
    move(-60, -60, 2000);
    closeClaw();
    move(-60, -60, 1000);
    move(60, -60, 2000);

    lineFollowOneSensor(60, 1000, 0, false);
    lineFollow(60, 2000, 2);
    RClaw(500);
    move(50, 20, 500);
    lineFollowOneSensor(60, 1500, 0, (1 == 2));
    closeClaw();
    LClaw(1500);
    lineFollowOneSensor(60, 1200, 1, (1 == 2));
    closeClaw();
    move(60, -60, 2400);
    lineFollow(60, 4000, 2);
    lineFollow(60, 1000, 0);
    move(60, 20, 1500);
    LClaw(500);
    move(-60, -20, 1500);
    closeClaw();
    move(20, 60, 1500);
    RClaw(500);
    move(-20, -60, 1500);
    closeClaw();

    return 0;
}
`;
const BASE = String.raw`#include <kipr/wombat.h>
#include <stdio.h>

// ports: right wheel 0, left wheel 1. This robot rolls forward on negative power.
#define RIGHT 0
#define LEFT 1
#define TICKS_PER_INCH 129.3

void wheels(int left, int right) {
    motor(LEFT, -left);
    motor(RIGHT, -right);
}

void drive(double inches, int power) {
    cmpc(LEFT);
    if (inches < 0) wheels(-power, -power);
    else wheels(power, power);
    while (abs(gmpc(LEFT)) < fabs(inches) * TICKS_PER_INCH) msleep(2);
    wheels(0, 0);
    msleep(150);
}

// degrees to the right; a minus sign turns left
void turn(double degrees) {
    double arc = fabs(degrees) * 3.14159 / 180 * 4.2;
    cmpc(LEFT);
    if (degrees > 0) wheels(40, -40);
    else wheels(-40, 40);
    while (abs(gmpc(LEFT)) < arc * TICKS_PER_INCH) msleep(2);
    wheels(0, 0);
    msleep(150);
}

`;
const POMS = String.raw`#include <kipr/wombat.h>
#include <stdio.h>

#define RIGHT 0        // motors
#define LEFT 1
#define LIFT 0         // servos
#define RIGHT_CLAW 1
#define LEFT_CLAW 2
#define RIGHT_EYE 0    // line sensors
#define LEFT_EYE 1

#define BLACK 1500
#define TICKS_PER_INCH 129.3
#define HALF_TRACK 4.2
#define COAST 6        // ticks it still rolls after the motors stop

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
        int p = 10 + (goal - done) / 20, fix = (r - l) / 6;
        done = (l + r) / 2.0;
        if (p > power) p = power;
        wheels(sign * (p + fix), straight ? sign * (p - fix) : -sign * (p - fix));
        msleep(4);
    }
    wheels(0, 0);
    msleep(100);
}

void drive(double inches) {
    roll(inches, 100, 1);
}

// degrees to the right; a minus sign turns left
void turn(double degrees) {
    roll(degrees * 3.14159 / 180 * HALF_TRACK, 60, 0);
}

// drive to a line across the way, then let each wheel find its edge with its own eye
void square_up(void) {
    int i;
    while (analog(LEFT_EYE) < BLACK && analog(RIGHT_EYE) < BLACK) {
        wheels(90, 90);
        msleep(4);
    }
    drive(-1.6);
    for (i = 0; i < 300; i++) {
        wheels(analog(LEFT_EYE) < BLACK ? 20 : -20, analog(RIGHT_EYE) < BLACK ? 20 : -20);
        msleep(4);
    }
    wheels(0, 0);
    msleep(60);
}

// right eye on the edge of the line, until the left eye meets the next one
void follow_line(int power) {
    cmpc(LEFT);
    while (analog(LEFT_EYE) < BLACK || abs(gmpc(LEFT)) < 5 * TICKS_PER_INCH) {
        if (analog(RIGHT_EYE) > BLACK) wheels(power * 0.8, power);
        else wheels(power, power * 0.8);
        msleep(4);
    }
}

// one eye on each side of the line
void straddle_line(double inches, int power) {
    cmpc(LEFT);
    cmpc(RIGHT);
    while (abs(gmpc(LEFT)) + abs(gmpc(RIGHT)) < 2 * inches * TICKS_PER_INCH) {
        if (analog(LEFT_EYE) > BLACK) wheels(power * 0.75, power);
        else if (analog(RIGHT_EYE) > BLACK) wheels(power, power * 0.75);
        else wheels(power, power);
        msleep(4);
    }
    wheels(0, 0);
    msleep(100);
}

void lift(int goal) {
    int at = get_servo_position(LIFT);
    while (at != goal) {
        at += at < goal ? 20 : -20;
        set_servo_position(LIFT, at);
        msleep(12);
    }
    msleep(100);
}

// 0 is closed
void claws(int left, int right) {
    set_servo_position(LEFT_CLAW, 2000 - left);
    set_servo_position(RIGHT_CLAW, right);
    msleep(400);
}

void grab(void) {
    lift(0);
    claws(0, 0);
    lift(1000);
}

void line_to_boxes(void) {
    drive(9);
    turn(30);
    square_up();
    drive(12);
    turn(45);
    while (analog(LEFT_EYE) < BLACK) wheels(45, 45);
    drive(2.9);
    turn(-45);
    follow_line(60);
}

int main(void) {
    enable_servos();
    wait_for_light(2);
    shut_down_in(118);

    printf("two orange poms\n");
    lift(1000);
    claws(850, 850);
    drive(3.1);
    grab();
    drive(14);
    turn(65);

    printf("follow the line to the end\n");
    line_to_boxes();

    printf("first box\n");
    turn(-28.5);
    drive(14.4);
    turn(118.5);
    drive(1.2);
    claws(500, 500);
    drive(-1);
    claws(0, 0);

    printf("back for two more\n");
    turn(60);
    drive(7);
    turn(30);
    square_up();
    drive(8.6);
    turn(40);
    drive(10.5);
    turn(-40);
    straddle_line(18.7, 70);
    drive(-7.7);
    turn(-90);
    drive(-1.3);
    claws(0, 850);
    grab();
    printf("the last one\n");
    turn(33);
    drive(14.2);
    turn(57);
    claws(850, 0);
    grab();
    drive(3.9);
    turn(-208.5);

    printf("follow the line to the end\n");
    line_to_boxes();

    printf("second box\n");
    turn(-28.5);
    drive(3);
    turn(-166.7);
    drive(-22.1);
    turn(-74.8);
    drive(1.2);
    claws(500, 500);
    drive(-2);
    printf("done\n");
    return 0;
}
`;
export const PROGRAMS = [
  { id: "drums", name: "Match: the drums", kind: "drum", note: "Waits in the drum lane until eight drums have rolled under its trough, lifts them out and sorts them: pink to the left, blue the other way.", start: { x: -37.4, z: 39.6, deg: 90 }, code: DRUMS },
  { id: "comp", name: "Match: the poms", kind: "claw", note: "Carries four orange poms across, comes back for three blue ones, then climbs the ramp and sweeps the deck into the upper start box.", start: { x: -28.4, z: 42.4, deg: 90 }, code: COMP },
  { id: "poms", name: "Orange poms to the boxes", note: "Takes orange poms in the claws, follows the line to the end of the board and leaves two in each packaging box. The claws ride on a lift here, because the boxes have walls 2 inches high.", start: { x: -30.4, z: 44.18, deg: 95 }, lift: true, kind: "lift", code: POMS },
  { id: "run", name: "Competition run", note: "The program this simulator was built around. Its start place and speed are my best estimate.", start: { x: -35.5, z: 42, deg: 81 }, kind: "lift", code: RUN },
  { id: "line", name: "Follow a line", note: "Both sensors watch the black line under the blue poms, and the claw pushes them aside as it goes.", start: { x: -44.4, z: 17.2, deg: 0 }, kind: "lift", code: BASE + String.raw`#define BLACK 1500

// the two sensors sit on either side of the line; when one sees black, steer back towards it
void follow(double inches, int power) {
    cmpc(LEFT);
    while (abs(gmpc(LEFT)) < inches * TICKS_PER_INCH) {
        if (analog(1) > BLACK) wheels(power / 3, power);
        else if (analog(0) > BLACK) wheels(power, power / 3);
        else wheels(power, power);
        msleep(5);
    }
    wheels(0, 0);
}

int main(void) {
    printf("following the line\n");
    follow(40, 42);
    printf("backing up\n");
    drive(-6, 42);
    return 0;
}
` },
  { id: "ramp", name: "Up the ramp", note: "Climbs to the upper warehouse on the line and pushes the poms into the upper start box.", start: { x: -39, z: 38.2, deg: -14.5 }, kind: "lift", code: BASE + String.raw`// how far each claw opens, in servo steps
void claws(int left, int right) {
    enable_servos();
    set_servo_position(2, 2000 - left);
    set_servo_position(1, right);
    msleep(500);
}

#define BLACK 1500

// the sensors sit on either side of the line; when one sees black, steer back towards it
void follow(double inches, int power) {
    cmpc(LEFT);
    while (abs(gmpc(LEFT)) < inches * TICKS_PER_INCH) {
        if (analog(1) > BLACK) wheels(power / 3, power);
        else if (analog(0) > BLACK) wheels(power, power / 3);
        else wheels(power, power);
        msleep(5);
    }
    wheels(0, 0);
}

int main(void) {
    drive(16, 45);
    printf("following the line up the ramp\n");
    follow(24, 45);
    claws(500, 500);
    follow(33, 45);
    printf("poms are in the upper start box\n");
    drive(-10, 45);
    printf("backing off\n");
    return 0;
}
` },
  { id: "fetch", name: "Fetch two poms", note: "Opens both claws, closes them on two blue poms and backs into the start box with them.", start: { x: -30.8, z: 44.4, deg: 90 }, kind: "lift", code: BASE + String.raw`// how far each claw opens, in servo steps
void claws(int left, int right) {
    enable_servos();
    set_servo_position(2, 2000 - left);
    set_servo_position(1, right);
    msleep(500);
}

int main(void) {
    drive(9, 40);
    claws(600, 600);
    drive(9, 40);
    claws(0, 0);
    printf("got them\n");
    drive(-(9 + 9), 40);
    printf("they are in the start box\n");
    return 0;
}
` },
  { id: "blank", name: "Start from scratch", note: "A few helper functions and an empty main. Write your own.", start: { x: -30.8, z: 42, deg: 90 }, kind: "lift", code: BASE + String.raw`int main(void) {
    printf("hello\n");
    drive(10, 50);
    turn(90);
    return 0;
}
` },
];
