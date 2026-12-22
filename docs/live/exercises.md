# Exercises: a drive from the start to the finish

A drive in a live class is an exercise: the instructor says what it is
for, puts down where it begins and where it ends, and every learner who
gets the wheel tries the same thing from the same place. The class sees the
task at the top of the board, the driver hears it with the wheel, and a car
crossing the finish tells everyone it made it.

## Setting one up (the instructor)

On a computer, Build opens on its first tab, **Exercise**
(`apps/live/app/components/class/host/exercise-panel.tsx`). On a tablet or
phone the same panel is the room sheet's first tab; while a start or finish is dragged out of the sheet, the sheet fades so the board shows where it lands. It reads top to bottom:

| Step                    | What the instructor does                                                                                                                                                                                                                               |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| What is this drive for? | One line in their own words, such as "Turn right at the roundabout", at most 60 letters. Enter or leaving the box shows it to the class.                                                                                                               |
| 1. The start            | Drag the start onto a lane. The school car parks on it, facing the green arrow. "Show and turn" brings the camera to it and picks the car, to turn it or line it up with the lane.                                                                     |
| 2. The finish           | Drag the finish onto a road; "Show" goes to it, "Take it off" removes it. Leave it off for a free drive.                                                                                                                                               |
| 3. Run it               | "Try it yourself" drives it first; "Hand the wheel" opens the wheel's queue. Every turn begins at the start.                                                                                                                                           |
| Save exercise           | Keeps the words, the start and the finish. Enabled once there are words and a start; it says "Saved" when the board matches, and "Save changes" after a move or a rename.                                                                              |
| Saved exercises         | Up to nine, numbered. "Set up" puts one's start and finish on the board for everyone at once; the one on the board is marked, or offers "Set up again" once its start or finish has moved. "New" clears the words to start another, keeping the board. |

A tick on each step shows it is on the board. The wheel's tab warns when
there is no start ("a turn begins wherever the car stands") with a link back
to the panel.

## What the class sees

- The exercise's words in a green chip on the lesson strip, beside the
  topic, on every screen (`ExerciseChip` in `lesson/lesson-layer.tsx`); on
  a phone it takes its own line under the topic, up to two lines long.
- "Start" on the ground just behind the start's bay, and "Finish" over the
  chequered line (`board/exercise-tags.tsx`).
- A green arrow at the start on the map, the way the car sets off, beside
  the finish's dot (`hud/minimap.tsx`).
- The driver's toast with the wheel names the task: "The wheel is yours:
  Turn right at the roundabout", then "From the green start to the
  chequered finish".
- Crossing the finish: "Amina made it to the finish" on every screen, as
  before.

## Every turn begins at the start

`control.give` puts the car on the board's start (`from: start ?? car`), not
where the last driver stopped, so each learner tries the same exercise.
With no start on the board, a turn carries on from where the car is.

## On the wire

| Message           | Who   | Carries          | Answer                                                                                                        |
| ----------------- | ----- | ---------------- | ------------------------------------------------------------------------------------------------------------- |
| `exercise.name`   | staff | the words        | `exercise` (`{ name, id }`, or null when empty); the saved one it was stays its `id`                          |
| `exercise.save`   | staff | (none)           | `exercises` and `exercise`; refused `empty` with no words, `no_start` with no start                           |
| `exercise.load`   | staff | a saved one's id | the start and finish as two ops (`start.set`, `finish.set`, each checked as a drag would be), then `exercise` |
| `exercise.remove` | staff | a saved one's id | `exercises`; the board keeps it, as words with no saved one                                                   |

Saving replaces the saved one the board came from, else one of the same
name, in its place; a new one goes last and a tenth drops the oldest
(`serve.ts`, tested in `serve.test.ts`, "exercises"). `ClassState` keeps
`exercise` and `exercises`, so a learner joining late sees both.
`exerciseChanged` (`apps/live/app/lib/class/exercise.ts`) is what "Save
changes" asks.
