# Swappable glTF Assets (`public/models/`)

Procedural geometry is the built-in default for all 3D scenes. If any optional `.glb` files are placed in this directory, scenes load them with Draco + Meshopt support instead:

| Filename | Target Scene | Transform / Budget Contract | Required Nodes / Materials |
| --- | --- | --- | --- |
| `boat.glb` | `#boat`, `#surface` | Length `1.6 m` along `+X`, `Y`-up, `<= 3,000` triangles | Material `Paper`, mesh node `Sail` (receives token sticker decal) |
| `figure.glb` | `#tower` | `1.8 m` tall (scaled to scene units), `<= 1,500` triangles | Standing silhouette figure |
| `tower.glb` | `#tower` | Unit height `1.0` (scaled along `Y` at runtime) | Front face node `Face` (receives 30d equity chart & change chip) |
| `rock_0.glb` – `rock_3.glb` | `#deep` | `<= 400` triangles each | Instanced across seabed |
