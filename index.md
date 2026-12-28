# How Should Sample Positioning Be Planned for a Raman or Spectroscopy Bench?

Plan sample positioning for a Raman or spectroscopy bench by fixing the measurement point first, then choosing only the axes that bring that point there. Many benches need a short XY move between sites and a small Z move for focus. Linear stages cover 15–50 mm total, and compact Z stages cover 6 mm or 8 mm. Confirm load, reversal and controller inclusion with engineering.

Spectroscopy users often care more about returning to a site than about covering a long stroke. That makes repeatability, approach direction and fixture seating more important than maximum travel. It also means a stage that is adequate for a survey scan may be the wrong choice if the sample must be removed and replaced between readings.

![Bearing linear stage CYDG28-0601-25-28](https://positioningstages.com/product/cydg28-0601-25-28.webp)

## Which axes does a spectroscopy sample actually need?

List the adjustments the operator makes today by hand. If the sample is slid under the objective to find a region, that is XY. If the objective or the sample is raised to focus, that is Z. If the sample is tilted to face a window, that may be a goniometer rather than a rotary stage, because a tilt about a centre above the table is not the same motion as a turn about the table axis.

Do not add an axis because it is available. Each extra axis adds height, cable load and another source of position error. A manual rotation of the sample holder, left in place, can be enough when angle is set once per sample and not changed during the spectrum.

## How short can the travel be if the sample is placed by hand?

Travel can be short when the operator places the sample near the measurement point and the motor only trims the position. The smallest XY assembly, CYDNXYS40-0401-5-20, publishes 5 mm on each axis, XY ±1.5 µm and 3 kg. That is an alignment stroke, not a scan across a large slide. A linear model such as CYGXN60-0601-20-28 publishes 20 mm travel, ±0.3 µm repeatability and 5 kg on a 60×60 mm crossed-roller table, which suits a longer trim or a row of sites on a small holder.

| Job on the bench | Candidate published motion | Figure to keep in view | Confirm with engineering |
| --- | --- | --- | --- |
| Trim a hand-placed sample in the plane | XY 5 mm per axis, CYDNXYS40-0401-5-20 | XY ±1.5 µm, 3 kg | Whether the spectrum needs reversal |
| Move between sites on a small holder | Linear 15–50 mm total | Crossed-roller models ±0.3 µm | Backlash and minimum increment, not published for open-loop linear stages |
| Focus trim | Compact Z 6 mm or 8 mm | ±3 µm, 3 kg or 4 kg | Power-off holding, not stated |
| Tilt the sample face | Goniometer arcs ±8.5° to ±4° | ±0.002°, centre height 50–125 mm | Motor on goniometer pages is not stated |

## Why can a spectrum move even when the stage returns?

A spectrum can change because the sample shifted in its holder, because the focus changed, or because the stage did not return. Those causes look similar in the data. Before blaming the stage, check whether the holder repeats when the sample is lifted and replaced. A stage repeatability figure assumes the payload stays the payload that was measured.

Open-loop stepper stages have no position feedback: the controller counts steps and trusts the mechanics, so a missed step under load or acceleration is not detected. The linear series page also notes that backlash and minimum incremental motion are not published, and that the catalogue does not state whether ± repeatability is unidirectional or bidirectional. If a site is approached from two directions, ask for that distinction.

The [motorized linear stage series](https://positioningstages.com/motorized-linear-stages/) is the place to compare guideway, travel and published repeatability for a single-axis sample move.

![Specification source labels](https://positioningstages.com/editorial/specification-basis.webp)

## What should be recorded with each positioning result?

Record the model, the approach direction, the payload including the holder, the orientation, and whether the sample was replaced. A repeatability number without those conditions is hard to compare with a later incoming check.

If the bench uses a Z focus, record whether the focus axis was moved after the XY position was set. A vertical move can shift the image if the axis is not square to the plane, and that shift can be mistaken for sample drift.

For focus travel and payload, the [vertical lift and Z stage series](https://positioningstages.com/vertical-lift-stages/) separates compact Z stages from heavier lift tables.

## What belongs in a spectroscopy positioning request?

State the sample size, the holder mass, the number of sites, the travel needed between sites, and whether the sample is loaded by hand near the beam. State the focus range if Z is motorized. Ask which figures are catalogue values and which are not confirmed, including controller and cables. Send the request to sales@positioningstages.com.

## Frequently asked questions

### Is a 5 mm XY travel enough for Raman sample positioning?

It can be enough when the operator places the sample near the beam and the stage only trims position. It is not enough if the motor must scan a long row of sites. Match travel to the distance between the farthest sites plus clearance.

### Does open-loop stepper control detect a missed step?

No. The linear series states that there is no position feedback, so a missed step under load or acceleration is not detected or corrected.

### Should a tilt of the sample be done with a rotary stage?

Not always. A goniometer swings about a rotation centre above the table, which can tilt a sample without translating it the way a table rotation would. Choose from the motion required at the measurement point.

### Can catalogue repeatability be copied into a spectroscopy method as the method repeatability?

No. Method repeatability includes the holder, the sample, the optics and the approach direction. Use the catalogue figure as a stage input, and confirm the test conditions with engineering.

Spectroscopy positioning questions can be sent to sales@positioningstages.com.
