# ATOMIX district assets

The public build serves a fixed set of [processed assets](../../frontend/studio-public/district/catalog.json) from the ATOMIX host. The catalog lists input SHA-256 values, output SHA-256 values, transfer sizes before HTTP compression and packed triangle counts. The two reference photographs remain outside Git. Building geometry, street layout, camera rig, clothing, chair, animations and signage were made for this visualization.

## Provenance

| Source | Use in ATOMIX |
| --- | --- |
| [Poly Haven](https://polyhaven.com/license) under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Docklands 02](https://polyhaven.com/a/docklands_02) supplies the high dynamic range environment and specular lighting. [Kloppenheim 06](https://polyhaven.com/a/kloppenheim_06_puresky) supplies the sky. These are lighting references. They do not identify the location of the virtual office. |
| Poly Haven under CC0 1.0 | [Tree Small 02](https://polyhaven.com/a/tree_small_02), [Shrub 04](https://polyhaven.com/a/shrub_04), [Potted Plant 01](https://polyhaven.com/a/potted_plant_01), [Potted Plant 04](https://polyhaven.com/a/potted_plant_04), [Modern Arm Chair 01](https://polyhaven.com/a/modern_arm_chair_01). Simplified, retextured with compressed maps, and prepared for instancing. The crown retains the original branch structure with sampled leaf positions and masked foliage cards. |
| [ambientCG](https://docs.ambientcg.com/license/) under CC0 1.0 | [Asphalt 026 A](https://ambientcg.com/view?id=Asphalt026A), [Paving Stones 092](https://ambientcg.com/view?id=PavingStones092), [Carpet 016](https://ambientcg.com/view?id=Carpet016), [Metal 032](https://ambientcg.com/view?id=Metal032), [Wood 049](https://ambientcg.com/view?id=Wood049), [Concrete 034](https://ambientcg.com/view?id=Concrete034). Color and packed tangent-space normal and roughness textures. |
| [MakeHuman hm08](https://github.com/makehumancommunity/makehuman/blob/master/makehuman/data/3dobjs/base.obj) under CC0 1.0 | Head and neck topology only. Office figures use original clothing, hair, accessories and poses. |
| [Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept) by Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Adaptations include mesh simplification, wheel alignment, removal of the plate, emblem and engine, simplified interiors, new physical materials and paint variants. Credit is also visible in About ATOMIX. No endorsement is implied. |

## Rebuilding

Run the commands from Git Bash in a clean worktree. Only the verified VNPT runner prepares model assets. A normal build uses the checked-in derivatives. No asset collection runs at browser load.

```bash
bash scripts/vnpt-remote preflight
bash scripts/vnpt-remote sync
bash scripts/vnpt-remote district-source
bash scripts/vnpt-remote district-art
bash scripts/vnpt-remote district-fetch
```

Review the catalog against the previous inputs before committing updated assets. Poly Haven download URLs and texture checksums are resolved from its [file metadata](https://polyhaven.com/our-api). The other providers' content digests are recorded in the catalog. The raw files stay in the build cache. No downloadable Blender project from an asset archive is executed.

The offline Blender job uses the isolated project image, disables auto-execution and constructs each articulated assembly in metres. A separate Blender job ray traces the fixed floor plan using a cosine-weighted hemisphere and one secondary diffuse ray at each hit. The atlas must be rebuilt if desk or partition coordinates move. [glTF Transform](https://gltf-transform.dev/) and Meshoptimizer simplify and compress the geometry. The client uses [GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html) with the bundled decoder. [PMREMGenerator](https://threejs.org/docs/pages/PMREMGenerator.html) prefilters the HDR environment for the roughness range of the materials. No external tile service is configured.
