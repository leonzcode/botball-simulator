# Botball Simulator

A 3D simulator I built to help my team test robot programs before the July 2026 Botball competition.

[Try the simulator](https://leonzhao.dev/botball/)

We had a single competition board so we needed to be able to reset it after each trial. With this setup other members of our team were able to simulate their paths while another was using the actual board. This was also useful during the Global Conference on Educational Robotics in July.

Current features include simulation of two robots simultaneously. The simulator supports editing of the C programs from the browser and shows highlighting of lines executed.

![Two robots running a match on the 2026 board alongside their C programs, wheel speeds and paths](simulator/images/live_match.png)

## Potential issues with turns

When I first created the simulator, I computed the movement of the robot based on the rotation of the wheels. Running the same code resulted in identical turns each time. But our robot didn't make identical turns. Even a small deviation could cause it to miss the next pickup. I was interested in finding out where the two paths started to diverge.

The map in the lower left shows the two paths:

![The map in the lower left shows the dashed purple path predicted from wheel rotation and the solid green path from the physics simulation.](simulator/images/debug_predicted_vs_simulated.png)

- **Dashed line:** The path computed from the rotation of the wheels. The linear velocity of the robot is the average of the velocities of the two wheels. The angular velocity is calculated as `(right wheel velocity - left wheel velocity) / distance between the wheels`.
- **Solid line:** The path of the robot in the physics simulation. With poor traction the wheels may rotate without moving the robot as far as expected. Collisions with the board may also affect the path.

The robot can compensate for errors in orientation using the black lines on the board. For example, [Robot 1's `square_up` function](robot-code/Robot1.c#L47) halts the wheel on the side where a sensor first detects a black line. The other wheel keeps rotating until its sensor also detects the line.

## Executing a path

1. Click **Run** to start both programs. Robot 1 sorts the drums and Robot 2 collects the colored balls. Click **Robot 1** or **Robot 2** to view its wheel speeds and line sensor readings.
2. Click **Debug** and then **Test 10 runs**. This runs the same programs once without random slip and then ten more times with varying amounts of slip.
3. Find the first point where the runs begin to diverge on the graph. Click that point to go to the relevant line of C code. Examine the distance the robot moved and the angle it turned.
4. Modify the program and try again to see if the runs stay closer together.

By default, **Random slip** is disabled for **Run**. Under **Debug > Random slip** you can enable it for individual runs and change the example ranges to match measurements from your robot.

## Run it on your computer

From the repository root, start the local server with Python 3:

```bash
cd simulator/code
python run.py
```

This opens [the simulator](http://localhost:8766/botball/) in your browser. Opening `index.html` directly won't work. Press Ctrl+C in the terminal to stop the server.

## Explore the code

| File | What it does |
| --- | --- |
| [cc.js](simulator/code/botball/js/cc.js) | Translates the supported C instructions into JavaScript that runs in the browser. |
| [motor.js](simulator/code/botball/js/motor.js) | Adjusts motor power based on the difference between the requested and measured wheel speeds. |
| [bot.js](simulator/code/botball/js/bot.js) | Calculates how the wheels push against the board and tracks the path predicted by wheel rotation. |
| [trace.js](simulator/code/botball/js/trace.js) | Records the robot's movements alongside the lines of C code that produced them. |
| [debug.js](simulator/code/botball/js/debug.js) | Compares repeated runs to show where small changes in wheel slip affect the route. |

To run a match on four board layouts without opening a browser, run `node test_match.mjs` from `simulator/code/` with Node.js installed. It prints each robot's finish time and the score for each layout.

## Credits

As our robotics team's code lead, I worked with my teammates on autonomous movement and line following.

See [CREDITS.md](CREDITS.md) for the libraries and 3D models used in the simulator.

## License

The simulator is licensed under the [MIT License](LICENSE). The libraries keep their own licenses, listed in
[CREDITS.md](CREDITS.md).
