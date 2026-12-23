# Checking a STEP File Before You Ask for a Machining Quote

A STEP file is the usual way to send a 3D part between companies, but the people who buy or check the part often have no CAD licence. That makes it easy for the wrong file to travel with an RFQ: an older revision, a model exported in the wrong units, or an assembly that includes parts nobody intends to machine. Checking the file before sending it saves a round of questions and avoids quotes based on the wrong geometry.

This article covers the checks worth making on a STEP file before a machining quote, and what the file cannot tell a supplier.

## Open the file and confirm it is the right part

The first check is identity. Open the file and look at the part. Is it the part you want made, in the revision you want made? Designers often keep several versions of a part, and file names do not always show the revision clearly. If the model and the drawing disagree, the quote and inspection can end up based on different geometry.

To open a STEP file without CAD software, a browser-based viewer can read the .step or .stp file, show the part as a 3D model and report its overall size and solid volume. The [browser-based STEP viewer from ProtoRFQ](https://protorfq.com/resources/step-viewer/) viewer works this way, and the file is not uploaded.

![Machined mounting plate, a milled part where the STEP model fixes the outline and hole positions](https://protorfq.com/images/products/imagegen-v1/prf-p002.webp)
*On a milled mounting plate, the STEP model fixes the outline and hole positions.*

## Confirm the units

Units are a common source of expensive mistakes. A part exported in inches and read as millimetres is 25.4 times too small. If the overall size reported by the viewer is far smaller or larger than expected, check the units before going further. If the viewer cannot read the unit, say whether the model is in millimetres or inches in the RFQ.

Overall size also helps choose stock. Comparing the bounding size of the part with standard bar and plate sizes shows how much material will be cut away, which is one of the drivers of machining cost.

## Use volume to estimate weight

The solid volume reported from the model can be combined with the nominal density of the material to estimate the finished part weight. Stock weight is different: it is the weight of the material before machining, and the finished part weighs less by the material removed. For planning shipments or comparing materials, knowing both is useful.

## Look for features that make machining harder

Rotate the model and look for thin walls, deep holes and hard-to-reach areas. Thin walls can deflect during machining, deep small-diameter holes are slower and can wander, and features that cannot be reached from one side need extra setups. Seeing these features early helps you understand why a quote may include extra time or suggest a design change.

Features that fit together with other parts deserve attention too. Bearing seats, dowel holes and bushing bores often carry fit classes such as H7, and the [clearance and interference values for ISO fits](https://protorfq.com/tolerances-standards/iso-286-fit-chart/) show how much clearance or interference a given hole and shaft pair allows.

![Machined housing, shaft and spur gear](https://protorfq.com/images/home/protorfq-cnc-static-v3-1920.webp)
*Housings, shafts and gears combine milled and turned features that a STEP model shows but does not tolerance.*

If two revisions exist, compare them before sending. Select the old and new files below the viewer: for STEP models, the overlay highlights mesh changes and lists changes to holes, and for PDFs the viewer compares all pages in order, including added or removed sheets. Resolve conflicting revisions before quoting.

## What a STEP file does not contain

The viewer shows geometry and colors. It does not show PMI, tolerances, annotations or the feature tree. Colors in a STEP file do not specify a material. A STEP model alone rarely carries tolerances, threads, surface roughness and inspection requirements, so add a PDF drawing for those.

An assembly can be opened too: all bodies in the STEP file are shown together, with the colors saved in the file, but the machining check and indicative price are for single parts. If the file does not state a length unit the viewer can read, any size would be a guess, so re-export it from CAD with the unit set to millimetres or inches.

Format also matters. IGES, SLDPRT, IPT and other CAD formats do not open in a STEP viewer, so export them to STEP first. Files up to 25 MB can be opened in the ProtoRFQ viewer, and larger assemblies can still be attached to an inquiry, up to 50 MB per file. For supported STEP files, overall dimensions, surface area and closed-solid volume use CAD geometry, while automatic hole and machining checks use the display mesh, so verify critical dimensions against the drawing.

### What to send with the STEP file

- **STEP file.** Send the STEP file of the revision you want made. It fixes the geometry, and the machinist programs from it.
- **2D drawing.** Add a PDF drawing for tolerances, threads, surface roughness and inspection.
- **Material and finish.** State the alloy or plastic grade and the surface treatment.
- **Quantity.** Give the first-order quantity and any repeat volumes, because setup cost is spread over the batch.
- **Units.** Say whether the model is in millimetres or inches if the viewer cannot read the unit.

## Frequently asked questions

### Can I open a STEP file without CAD software?

Yes. A browser-based STEP viewer can read a .step or .stp file, display the part as a 3D model and report overall size and solid volume.

### Why do units matter in a STEP file?

A part exported in inches and read as millimetres is 25.4 times too small, which would make any quote or machining based on it wrong.

### Does a STEP file include tolerances?

A STEP model alone rarely carries tolerances, threads, surface roughness and inspection requirements. Add a PDF drawing for those.

### Can I open other CAD formats in a STEP viewer?

IGES, SLDPRT, IPT and other CAD formats do not open in a STEP viewer. Export them to STEP first.

Questions about files for a quote can be sent to [sales@protorfq.com](mailto:sales@protorfq.com).