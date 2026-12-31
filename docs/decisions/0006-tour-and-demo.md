# 0006: Tour steps arrive with their features; the demo is the real app

**Tour.** The brief lists six steps, each a real action. Three need features from later phases. A step that only describes something is not a real action, so the tour has the steps that work now: save, pin, ask. Reminder joins in Phase 4, deletion rule in Phase 4, brief and widget in Phase 6. `profiles.tour_step` already keeps their numbers (4, 5, 6) free. The Phase 2 gate was run on the three steps; it runs again whenever a step joins.

**Demo.** `/demo` uses the real tray, note page and Ask on a separate local database with no sync. Topic, due date and deletion date are local-only `marks` until Phases 3 and 4 give notes those fields.

**Sources that roll.** A sideways force left most buried marbles in place: in a simulation of 22 marbles, 1 to 10 reached the far side, depending on force and lift. Sources are now lifted clear and carried across, and the others make room.

**Ask without AI.** Phase 2 matches words, with a threshold below which it says the notes do not cover the question. Phase 3 adds meaning search and written answers on top.
