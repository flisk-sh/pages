# Practical Tolerance Stack-Up and Bore-Shaft Fit Selection for CNC Prototype Parts

When mechanical engineers transition a CAD assembly from concept validation to machined metal prototypes, the most expensive mistakes rarely come from the nominal geometry. Instead, they show up during first-article assembly when bearings bind, dowel pins shear during press-fit insertion, or O-ring grooves leak under hydraulic test pressure. Addressing tolerance stack-up and standardized bore-shaft fits before releasing drawings to the shop floor prevents rework, shortens iteration cycles, and keeps prototype machining budgets predictable.

## Why Nominal CAD Geometry Fails on the Shop Floor

Solid models represent theoretically exact dimensions, whereas every subtractive machining process introduces measurable variation from tool deflection, spindle runout, thermal expansion, and fixture repeatability. On a standard 3-axis or 5-axis CNC mill, holding general tolerances to ISO 2768-mK is straightforward and economical. Pushing non-critical external walls or clearance features to ±0.01 mm adds unnecessary probing cycles, slower finishing passes, and higher scrap rates without improving assembly performance.

A disciplined drawing separates functional datums from non-critical surfaces. Start by identifying the primary datum plane that locates the part in the assembly, followed by secondary and tertiary datums that constrain rotation and translation. Apply geometric dimensioning and tolerancing (GD&T) callouts—such as perpendicularity, concentricity, and true position—only where mating hardware actually depends on those relationships. When teams prepare drawings for [CNC prototype machining](https://protorfq.com/services/cnc-prototype-machining/), clear datum schemes allow machinists to plan single-setup clamping strategies that hold tight relative accuracy between critical bores without inflating setup time.

## Selecting Standardized Bore-Shaft Fits with ISO 286

Rather than inventing arbitrary plus/minus limits for every pin, bushing, and bearing journal, engineers rely on the ISO 286 limits-and-fits system. The hole-basis convention (uppercase `H` hole paired with a lowercase shaft letter) is the preferred default for machined components because standard reamers, boring bars, and plug gauges are stocked around `H7` and `H8` holes while shafts can be turned or ground to any matching tolerance band.

Three fit families cover nearly all prototype assemblies:

- **Clearance fits (`H7/g6`, `H7/f7`, `H8/f7`)**: Provide guaranteed positive clearance for sliding shafts, guide pins, and lubricated rotating journals. `H7/g6` offers accurate location with minimal radial play, while `H7/f7` accommodates thermal expansion and light running speeds.
- **Transition fits (`H7/k6`, `H7/j6`, `H7/m6`)**: Deliver accurate centering where slight clearance or light interference is acceptable, common in locating dowels, gear hubs, and alignment spigots that must be disassembled during field service.
- **Interference fits (`H7/p6`, `H7/s6`)**: Generate permanent radial press force for bearing races, hardened bushings, and torque-transmitting hubs. Always verify wall thickness and yield strength—especially in 6061-T6 aluminum housings—so press-fit hoop stress does not crack or distort adjacent features.

Before locking in drawing limits for mating diameters across different size ranges, checking the exact upper and lower deviations in an [ISO 286 fit chart](https://protorfq.com/tolerances-standards/iso-286-fit-chart/) ensures that worst-case minimum clearance and maximum interference match the bearing or fastener manufacturer's specification.

## Worst-Case vs. Statistical Tolerance Stack-Up

When three or more machined components stack along a single functional gap, engineers must choose between worst-case (arithmetic) stack-up analysis and Root Sum of Squares (RSS) statistical analysis.

Worst-case analysis sums the absolute tolerances of every contributing feature. It guarantees 100% assembly interchangeability even if every single part lands at its extreme upper or lower limit simultaneously. For low-volume prototype batches of 1 to 25 units—where parts may come from a single cutter setup that skews consistently toward one side of the tolerance band—worst-case stack-up is the safer method.

Statistical RSS analysis assumes independent, normally distributed dimensions centered on the nominal value. While RSS allows looser individual tolerances in high-volume production with statistical process control (SPC), relying on RSS during early CNC prototyping can lead to unexpected assembly interference if a single batch runs near the upper control limit. A practical compromise is to run worst-case stack-up on safety-critical seals, hard stops, and bearing preloads, while reserving RSS for cosmetic panel gaps.

## Inspecting 3D Geometry Before Requesting Quotes

Many quoting delays stem from incomplete native CAD exports, missing internal threads, or unintended sharp internal corners that require electrical discharge machining (EDM) rather than standard end mills. Reviewing the exported neutral STEP (`AP214` or `AP242`) file before sending out an RFQ package catches broken faces, zero-thickness walls, and deep narrow pockets with high length-to-diameter ratios.

Engineers and procurement teams can inspect exported assemblies directly in the browser using a free [online STEP file viewer](https://protorfq.com/resources/step-viewer/) to verify part orientation, bounding-box dimensions, and internal hole intersections without opening a heavy desktop CAD workstation. Combining a clean STEP file with a concise 2D PDF drawing that calls out threads, surface finish (`Ra`), heat treatment, and critical ISO 286 fits gives the machine shop everything required for an accurate quote and repeatable first-article inspection.

## Material and Surface Finish Considerations

Surface roughness interacts directly with fit accuracy. A standard as-machined `Ra 1.6 µm` finish works well for structural brackets and clearance fits, whereas dynamic O-ring sealing bores and precision press-fit bearing journals generally require `Ra 0.8 µm` or finer so asperity peaks do not wear down and loosen the fit during initial break-in.

Post-machining finishes also alter part dimensions. Type II clear or black anodizing on aluminum typically adds 5 to 12 µm per surface (half penetrating, half building up), while Type III hardcoat anodizing adds 25 to 50 µm total thickness per surface. Always specify on the drawing whether tight ISO 286 bores apply **before** or **after** plating, and mask precision bearing seats when hardcoat buildup would push diameters out of tolerance.

## Frequently Asked Questions

### What is the most cost-effective default tolerance for CNC prototype parts?
ISO 2768-mK (or ±0.125 mm for machined metals) is the standard default for non-critical features. Reserve ±0.025 mm or tighter ISO 286 IT7/IT6 limits strictly for mating bores, bearing journals, and datum surfaces.

### Should I choose hole-basis or shaft-basis fits?
Use hole-basis fits (`H7` paired with an appropriate shaft letter) whenever possible. Standard reamers and inspection gauges are built for `H`-class holes, whereas shafts can be turned or ground to any tolerance band without specialized tooling.

### How do I account for anodizing thickness on tight bores?
State clearly on the 2D drawing whether critical dimensions apply pre-finish or post-finish, and call out masking on `H7` bearing bores and tapped holes when specifying Type III hard anodizing or powder coating.

### Why send both a STEP file and a 2D PDF drawing for CNC quoting?
The 3D STEP file drives CAM toolpath generation, while the 2D PDF drawing communicates tolerances, GD&T datums, thread standards, surface roughness, and finishing requirements that neutral 3D geometry alone cannot carry.

---

*For engineering inquiries or CNC prototype quoting assistance, contact ProtoRFQ at sales@protorfq.com.*
