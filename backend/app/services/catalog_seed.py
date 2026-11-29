"""Starting catalog: what goes into a house, the options for each thing, and three tiers per option.

Brands and prices are PLACEHOLDERS chosen to show the structure (Chennai market, rough 2026 figures).
The owner corrects them in the app or in the spreadsheet and imports it back.

Units (`per`) decide the default quantity from the plan:
  sqft      built-up area            bathroom / bedroom / kitchen / window / floor   counted from the plan
  fixed     one for the house        running_ft   compound wall length from the plot
Add-ons are not in the per-sq.ft price: their full price is added when chosen.
For everything else the tier's standard choice is in the per-sq.ft price; a change adds or takes off
the price difference × quantity."""

TBC = "Estimate, to confirm"


def v(brand, model="", price=0, spec=""):
    return {"brand": brand, "model": model, "spec": spec, "price": price}


def item(name, per, options, standard=None, addon=False, note=""):
    """options: {option name: [tier1, tier2, tier3]}; standard: {tier: option name} (default: first option)."""
    first = next(iter(options))
    return {"name": name, "per": per, "addon": addon, "note": note, "options": options,
            "standard": {t: (standard or {}).get(t, first) for t in (1, 2, 3)}}


CATALOG = [
    ("Structure and materials", [
        item("Cement", "sqft", {"Cement": [v("Chettinad / Ramco", "OPC 53 + PPC", 0), v("UltraTech", "OPC 53 + PPC", 8), v("UltraTech Premium", "OPC 53", 15)]}),
        item("Steel (TMT bars)", "sqft", {"TMT": [v("Kamatchi", "Fe 500", 0), v("ARS / JSW Neosteel", "Fe 500D", 20), v("Tata Tiscon", "Fe 550D", 40)]}),
        item("Walls", "sqft", {"Bricks": [v("Chamber bricks", "9\" walls", 0), v("Wire-cut bricks", "9\" walls", 30), v("Wire-cut bricks", "9\" walls, premium", 45)],
                               "AAC blocks": [v("AAC blocks", "8\" walls", 10), v("Magicrete / Renacon", "8\" walls", 25), v("Siporex", "8\" walls", 40)]}),
        item("Concrete", "sqft", {"Concrete": [v("Site mix", "M20", 0), v("Ready mix (RMC)", "M20 for slabs", 25), v("Ready mix (RMC)", "M25 for all RCC", 45)]}),
        item("Waterproofing", "sqft", {"Waterproofing": [v("Dr. Fixit", "Roof and bathrooms", 0), v("Dr. Fixit", "Roof, bathrooms, sunshades", 15), v("Fosroc", "Full: roof, bathrooms, walls", 35)]}),
    ]),
    ("Electrical", [
        item("Wires", "sqft", {"FR wires": [v("Orbit / Kundhan", "FR", 0), v("Finolex", "FR", 20), v("Havells / Polycab", "FR-LSH", 35)]}),
        item("Switches and sockets", "sqft", {"Modular": [v("Anchor Roma", "", 0), v("Legrand Myrius / Schneider", "", 25), v("Legrand Arteor", "Premium plates", 60)]}),
        item("Points included", "fixed", {"Points": [v("", "Per house", 0, "5A: 160 · 15A: 16 · AC: 6"), v("", "Per house", 0, "5A: 180 · 15A: 20 · AC: 8"), v("", "Per house", 0, "5A: 220 · 15A: 24 · AC: 10")]}),
        item("Distribution board and MCBs", "floor", {"MCB": [v("Anchor / Havells", "", 0), v("Havells / Legrand", "", 4000), v("Schneider / Legrand", "With RCCB", 9000)]}),
        item("Light fittings and fans", "bedroom", {"Fittings": [v("Not included", "", 0), v("Basic LED + fans", "Crompton / Havells", 8000), v("Designer LED + BLDC fans", "Atomberg / Philips", 18000)]}, addon=True),
    ]),
    ("Bathroom", [
        item("Western closet", "bathroom", {
            "Floor mounted": [v("Cera / Hindware", "Floor mounted", 6000), v("Parryware", "Floor mounted, soft close", 11000), v("Jaquar", "Floor mounted, rimless", 20000)],
            "Wall hung, concealed cistern": [v("Hindware + concealed cistern", "Wall hung", 22000), v("Parryware Cascade + concealed cistern", "Wall hung", 30000), v("Kohler / Grohe + Geberit cistern", "Wall hung", 55000)]},
            standard={1: "Floor mounted", 2: "Wall hung, concealed cistern", 3: "Wall hung, concealed cistern"}),
        item("Wash basin", "bathroom", {
            "Wall mounted": [v("Hindware", "Wall mounted", 2000), v("Parryware", "Wall mounted with half pedestal", 4500), v("Jaquar", "Wall mounted", 9000)],
            "Counter top": [v("Hindware", "Counter top on granite", 5000), v("Parryware", "Counter top on granite", 8000), v("Kohler", "Counter top on quartz", 16000)]},
            standard={1: "Wall mounted", 2: "Wall mounted", 3: "Counter top"}),
        item("Shower and mixer", "bathroom", {
            "Exposed mixer": [v("Parryware", "3-in-1 wall mixer + overhead shower", 4500), v("Jaquar Continental", "Wall mixer + overhead shower", 9000), v("Jaquar / Grohe", "Wall mixer + rain shower", 18000)],
            "Concealed diverter": [v("Hindware", "Concealed diverter + overhead shower", 9000), v("Jaquar", "Concealed diverter + overhead shower", 16000), v("Grohe / Kohler", "Concealed diverter + rain shower", 32000)]},
            standard={1: "Exposed mixer", 2: "Exposed mixer", 3: "Concealed diverter"}),
        item("Health faucet and angle valves", "bathroom", {"Fittings": [v("Parryware", "", 1200), v("Jaquar", "", 2500), v("Jaquar / Grohe", "", 4500)]}),
        item("Bathroom tiles", "bathroom", {"Tiles": [v("Johnson / Somany", "Wall to 7 ft, anti-skid floor, ₹45/sq.ft", 0), v("Kajaria", "Wall to ceiling, ₹70/sq.ft", 9000), v("Kajaria / Simpolo", "Wall to ceiling, large format, ₹120/sq.ft", 22000)]}),
        item("Mirror and accessories", "bathroom", {"Accessories": [v("Basic", "Mirror, towel rod, soap dish", 1500), v("Jaquar", "Mirror, towel rail, shelf", 4000), v("Jaquar / Kohler", "LED mirror, full set", 10000)]}),
    ]),
    ("Kitchen", [
        item("Counter top", "kitchen", {
            "Granite": [v("Black granite", "24\" platform, 10 ft", 0), v("Galaxy / Tan brown granite", "24\" platform, 10 ft", 6000), v("Premium granite", "24\" platform + breakfast counter", 18000)],
            "Marble": [v("Indian marble", "24\" platform, 10 ft", 4000), v("Makrana marble", "24\" platform, 10 ft", 12000), v("Italian marble", "24\" platform, 10 ft", 30000)],
            "Quartz": [v("Quartz", "24\" platform, 10 ft", 15000), v("Quartz", "Premium colours", 25000), v("Quartz", "Premium + breakfast counter", 40000)]}),
        item("Kitchen sink", "kitchen", {
            "Stainless steel": [v("Nirali / local SS", "Single bowl 2 × 1½", 3000), v("Nirali", "Double bowl", 7000), v("Franke", "Double bowl, drainboard", 14000)],
            "Quartz sink": [v("Carysil", "Single bowl", 9000), v("Carysil", "Double bowl", 14000), v("Franke / Carysil", "Large double bowl", 22000)]}),
        item("Sink tap", "kitchen", {"Tap": [v("Parryware", "Swan neck", 1200), v("Jaquar", "Swan neck, wall mounted", 3000), v("Jaquar / Grohe", "Pull-out", 9000)]}),
        item("Wall tiles above platform", "kitchen", {"Tiles": [v("Johnson / Somany", "4 ft high", 0), v("Kajaria", "Up to ceiling", 4000), v("Designer tiles", "Up to ceiling", 9000)]}),
    ]),
    ("Doors and windows", [
        item("Main door", "fixed", {"Wood": [v("Padak wood", "7 × 3½ ft frame and shutter", 0), v("Vengai wood", "7 × 3½ ft, carved", 25000), v("Burma teak", "7 × 3½ ft, carved", 75000)]}),
        item("Main door lock and fittings", "fixed", {"Fittings": [v("Brass", "Mortise lock ₹1,500, hinges, tower bolt", 0), v("Dorset / Godrej", "Mortise lock set", 3000), v("Yale / Godrej digital lock", "Digital lock + brass fittings", 18000)]}),
        item("Bedroom doors", "bedroom", {
            "Flush door": [v("Flush door", "Sunmica both sides", 0), v("Flush door", "Veneer + polish", 4000), v("Flush door, teak frame", "Veneer + PU polish", 9000)],
            "Wood panel door": [v("Vengai", "Panel door", 8000), v("Teak frame + vengai shutter", "Panel door", 14000), v("Burma teak", "Panel door", 30000)]}),
        item("Bathroom doors", "bathroom", {"PVC / WPC": [v("PVC door", "", 0), v("WPC door", "Laminated", 3000), v("WPC door", "Designer laminate", 6000)]},
             standard={1: "PVC / WPC", 2: "PVC / WPC", 3: "PVC / WPC"}),
        item("Windows", "window", {
            "UPVC": [v("Local UPVC", "Sliding, 5 mm glass", 0), v("Fenesta / Encraft", "Sliding, toughened glass", 6000), v("Fenesta", "Casement, toughened glass, mesh", 12000)],
            "Wood": [v("Padak wood", "Single shutter", 2000), v("Vengai wood", "With grills", 7000), v("Teak wood", "With grills", 15000)]},
            standard={1: "UPVC", 2: "UPVC", 3: "Wood"}),
        item("Window grills", "window", {"MS grills": [v("MS grills", "Standard", 0), v("MS grills", "Design", 1500), v("SS grills", "Design", 4000)]}),
    ]),
    ("Flooring and staircase", [
        item("Floor tiles (rooms and hall)", "sqft", {
            "Vitrified tiles": [v("Johnson", "2 × 2 ft, ₹60/sq.ft", 0), v("Kajaria", "2 × 4 ft GVT, ₹95/sq.ft", 35), v("Simpolo / Somany slab", "4 × 8 ft slab, ₹160/sq.ft", 100)],
            "Granite": [v("Granite", "Black / tan", 40), v("Granite", "Premium", 70), v("Granite", "Imported", 140)],
            "Marble": [v("Indian marble", "Polished", 60), v("Makrana marble", "Polished", 150), v("Italian marble", "Polished", 400)]}),
        item("Staircase steps", "floor", {
            "Marble": [v("Green marble", "", 0), v("Granite", "", 8000), v("Granite", "Premium, with nosing", 20000)]}),
        item("Staircase railing", "floor", {"Railing": [v("SS hand rail", "", 0), v("SS + glass", "", 15000), v("Wood + glass", "Teak hand rail", 35000)]}),
        item("Terrace finish", "fixed", {"Terrace": [v("Red press tiles", "9 × 9\"", 0), v("Heat-reflective tiles", "", 20000), v("Heat-reflective tiles + waterproofing coat", "", 45000)]}),
    ]),
    ("Painting", [
        item("Inside walls", "sqft", {"Emulsion": [v("Asian Tractor Emulsion", "1 coat putty + 2 coats", 0), v("Asian Apcolite / Nippon", "2 coats putty + 2 coats", 8), v("Asian Royale", "2 coats putty + 3 coats", 20)]}),
        item("Outside walls", "sqft", {"Exterior": [v("Asian Apex", "2 coats", 0), v("Asian Apex Ultima", "2 coats", 6), v("Asian Ultima Protek", "Primer + 2 coats", 15)]}),
        item("Doors and windows polish", "fixed", {"Polish": [v("Enamel paint", "", 0), v("Melamine polish", "", 15000), v("PU polish", "", 40000)]}),
    ]),
    ("Water and plumbing", [
        item("Pipes", "sqft", {"Pipes": [v("Varun", "PVC", 0), v("Supreme", "CPVC hot and cold", 15), v("Astral", "CPVC hot and cold", 25)]}),
        item("Overhead tank", "fixed", {
            "PVC tank": [v("Sintex", "2000 L", 0), v("Sintex", "3000 L, 3 layer", 6000), v("Sintex / Vectus", "5000 L, 4 layer", 15000)],
            "RCC tank": [v("RCC tank", "3000 L", 25000), v("RCC tank", "5000 L", 35000), v("RCC tank", "8000 L", 50000)]}),
    ]),
    ("Add-ons (not in the per sq.ft price)", [
        item("Sump", "fixed", {"RCC sump": [v("RCC sump", "8000 L", 120000), v("RCC sump", "12000 L", 175000), v("RCC sump", "15000 L", 210000)]}, addon=True),
        item("Borewell", "fixed", {"Borewell": [v("Borewell", "Up to 300 ft + 1 HP motor", 90000), v("Borewell", "Up to 400 ft + 1.5 HP motor", 130000), v("Borewell", "Up to 500 ft + 2 HP motor", 170000)]}, addon=True),
        item("Septic tank and drainage", "fixed", {"Drainage": [v("Septic tank", "With soak pit", 90000), v("Sewer connection", "To street line", 60000), v("Septic tank + sewer ready", "", 120000)]}, addon=True),
        item("Rainwater harvesting", "fixed", {"RWH": [v("RWH pit", "", 25000), v("RWH pit", "With filter", 40000), v("RWH + recharge well", "", 70000)]}, addon=True),
        item("Compound wall", "running_ft", {"Wall": [v("Brick wall", "5 ft high", 1100), v("Brick wall", "6 ft, plastered and painted", 1500), v("Brick wall", "6 ft, cladding", 2200)]}, addon=True),
        item("Main gate", "fixed", {"Gate": [v("MS gate", "12 ft", 45000), v("MS gate", "12 ft, design", 75000), v("SS gate", "12 ft", 140000)]}, addon=True),
        item("Paver blocks (parking)", "fixed", {"Pavers": [v("Paver blocks", "300 sq.ft", 25000), v("Paver blocks", "500 sq.ft", 40000), v("Stone / grass pavers", "500 sq.ft", 75000)]}, addon=True),
        item("EB panel and 3 phase wiring", "fixed", {"EB": [v("EB panel board", "Single phase", 30000), v("EB panel board", "3 phase", 45000), v("EB panel board", "3 phase + changeover", 65000)]}, addon=True),
        item("UPS / inverter wiring", "fixed", {"UPS": [v("Inverter wiring", "Lights and fans", 10000), v("Inverter wiring", "Lights, fans, plugs", 18000), v("Separate UPS circuit", "Whole house", 30000)]}, addon=True),
        item("CCTV pipe and wiring", "fixed", {"CCTV": [v("Pipe and wire", "4 cameras", 15000), v("Pipe and wire", "8 cameras", 25000), v("Pipe and wire", "12 cameras", 35000)]}, addon=True),
        item("Solar water heater", "fixed", {"Solar": [v("Racold / V-Guard", "100 L", 25000), v("Racold / V-Guard", "200 L", 40000), v("Supreme Solar", "300 L", 60000)]}, addon=True),
        item("Pest control (anti-termite)", "fixed", {"Pest": [v("Pre-construction", "Foundation", 15000), v("Pre + post construction", "", 25000), v("Pre + post + 5 yr warranty", "", 35000)]}, addon=True),
        item("Elevation work", "fixed", {"Elevation": [v("Basic elevation", "Paint bands", 40000), v("Elevation", "Cladding on front", 120000), v("Elevation", "ACP / stone cladding", 300000)]}, addon=True),
    ]),
]

# Placeholder drawings (tools/catalog_art.py -> app/public/catalog/<key>.png), per item or per item + option.
ART = {
    "Cement": "cement", "Steel (TMT bars)": "steel", ("Walls", "Bricks"): "bricks", ("Walls", "AAC blocks"): "blocks",
    "Concrete": "concrete", "Waterproofing": "waterproofing",
    "Wires": "wires", "Switches and sockets": "switch", "Points included": "points", "Distribution board and MCBs": "mcb",
    "Light fittings and fans": "light",
    ("Western closet", "Floor mounted"): "wc_floor", ("Western closet", "Wall hung, concealed cistern"): "wc_wall",
    ("Wash basin", "Wall mounted"): "basin_wall", ("Wash basin", "Counter top"): "basin_counter",
    ("Shower and mixer", "Exposed mixer"): "shower", ("Shower and mixer", "Concealed diverter"): "shower_concealed",
    "Health faucet and angle valves": "faucet", "Bathroom tiles": "bath_tiles", "Mirror and accessories": "mirror",
    ("Counter top", "Granite"): "granite", ("Counter top", "Marble"): "marble", ("Counter top", "Quartz"): "quartz",
    ("Kitchen sink", "Stainless steel"): "sink_ss", ("Kitchen sink", "Quartz sink"): "sink_quartz",
    "Sink tap": "tap", "Wall tiles above platform": "backsplash",
    "Main door": "main_door", "Main door lock and fittings": "lock",
    ("Bedroom doors", "Flush door"): "flush_door", ("Bedroom doors", "Wood panel door"): "panel_door",
    "Bathroom doors": "bath_door", ("Windows", "UPVC"): "window_upvc", ("Windows", "Wood"): "window_wood", "Window grills": "grill",
    ("Floor tiles (rooms and hall)", "Vitrified tiles"): "tiles_floor", ("Floor tiles (rooms and hall)", "Granite"): "granite_floor",
    ("Floor tiles (rooms and hall)", "Marble"): "marble_floor",
    "Staircase steps": "stairs", "Staircase railing": "railing", "Terrace finish": "terrace",
    "Inside walls": "paint_in", "Outside walls": "paint_out", "Doors and windows polish": "polish",
    "Pipes": "pipes", ("Overhead tank", "PVC tank"): "tank_pvc", ("Overhead tank", "RCC tank"): "tank_rcc",
    "Sump": "sump", "Borewell": "borewell", "Septic tank and drainage": "septic", "Rainwater harvesting": "rwh",
    "Compound wall": "compound", "Main gate": "gate", "Paver blocks (parking)": "pavers", "EB panel and 3 phase wiring": "eb_panel",
    "UPS / inverter wiring": "ups", "CCTV pipe and wiring": "cctv", "Solar water heater": "solar", "Pest control (anti-termite)": "pest",
    "Elevation work": "elevation",
}


def art(item: str, option: str) -> str | None:
    key = ART.get((item, option)) or ART.get(item)
    return f"/catalog/{key}.png" if key else None


TIERS = [
    {"level": 1, "name": "Tier 1 · Standard", "premium": 0, "note": "Good brands, value for money"},
    {"level": 2, "name": "Tier 2 · Premium", "premium": 400, "note": "Better brands and finishes"},
    {"level": 3, "name": "Tier 3 · Luxury", "premium": 800, "note": "Top brands, concealed fittings, teak"},
]

# The contractor's construction standard: shown to the customer but the same in every tier, not a choice.
FIXED = {"Cement", "Steel (TMT bars)", "Walls", "Concrete", "Waterproofing", "Wires", "Points included",
         "Distribution board and MCBs", "Pipes", "Health faucet and angle valves", "Window grills", "Terrace finish",
         "Wall tiles above platform", "Bathroom doors", "Doors and windows polish"}


def tiered(name: str) -> bool:
    return name not in FIXED

# One stage plan, in plain steps; the owner can change the percentages.
DEFAULT_STAGES = [
    ("Advance", "At signing the agreement", 10), ("Foundation", "When foundation and basement are done", 15),
    ("Ground floor roof", "When the ground floor roof slab is laid", 15), ("First floor roof", "When the first floor roof slab is laid", 15),
    ("Second floor roof", "When the second floor roof slab is laid", 10), ("Brick work", "When brick work is done", 10),
    ("Plastering", "When plastering is done", 10), ("Flooring", "When flooring is done", 10), ("Handover", "At handover", 5),
]

NOT_INCLUDED = [
    {"name": "Water and electricity during construction", "note": "Supplied by the house owner", "rate_paise": None, "unit": ""},
    {"name": "Approvals, plan sanction, EB and water connection fees", "note": "Paid by the house owner", "rate_paise": None, "unit": ""},
    {"name": "Extra 5 A point", "note": "", "rate_paise": 800_00, "unit": "per point"},
    {"name": "Extra 15 A point", "note": "", "rate_paise": 2000_00, "unit": "per point"},
    {"name": "Extra AC point", "note": "", "rate_paise": 3000_00, "unit": "per point"},
    {"name": "Cement (for extra work)", "note": "", "rate_paise": 450_00, "unit": "per bag"},
    {"name": "Steel (for extra work)", "note": "", "rate_paise": 65_00, "unit": "per kg"},
]
