"""Starting content for the quote tiers, taken from Sai Constructions' own agreement (Jan 2022).

Tier 1 is that agreement's specification. Tiers 2 and 3 start as copies for the owner to upgrade
(brands, allowances, rate). Prices are the 2022 figures: the owner updates them in the app."""

R = 100  # paise per rupee


def _i(name, spec="", brand="", allowance=None):
    return {"name": name, "spec": spec, "brand": brand, "allowance_paise": allowance * R if allowance else None, "link": None, "photo_file_id": None}


TIER1_SECTIONS = [
    {"title": "Structure", "items": [
        _i("Foundation", "Earth excavation 7 ft deep from ground level for columns, reinforcement as per plan. Column 12\" × 9\", plinth beam 15\" × 9\""),
        _i("Basement", "9\" brick work in cement mortar 1:5, 3 ft height; earth filling with filling sand or gravel"),
        _i("PCC", "Plain cement concrete 1:5:10 for foundation and basement"),
        _i("RCC", "Column footing, columns, plinth beam, lintel, sunshade, loft and roof slab in CC 1:2:4 with suitable reinforcement"),
        _i("Super structure", "9\" brick work, 10 ft height per floor"),
        _i("Plastering", "CM 1:3 for RCC items and CM 1:4 for walls; neat finish inside and outside, sponge finish"),
        _i("Weathering course", "Press tiles in CM 1:4 over brick jelly concrete in LM 1:4, average 3\" thick"),
        _i("Parapet wall", "3'6\" height, 4½\" thick"),
    ]},
    {"title": "Cement, steel and bricks", "items": [
        _i("Cement for RCC", brand="UltraTech / Coromandel"),
        _i("Cement for brick work and plastering", brand="Chettinad / Ramco"),
        _i("Steel", brand="Kamatchi"),
        _i("Bricks", brand="Chamber bricks"),
    ]},
    {"title": "Electrical", "items": [
        _i("Points included", "5 A points: 160 nos · 15 A points: 16 nos · AC points: 6 nos"),
        _i("Wires and pipes", brand="Orbit or Kundhan"),
        _i("Switches", brand="Anchor Roma", allowance=30),
    ]},
    {"title": "Plumbing and sanitary", "items": [
        _i("Pipes", "¾\" PVC delivery lines inside and outside bathrooms; 1\" PVC suction line from motor to overhead tank", brand="Varun"),
        _i("Western closet (wall mounted)", "1 per bathroom", brand="Parryware Cascade", allowance=9000),
        _i("Wall mixer 3-in-1 with diverter and head shower", brand="Parryware Jade", allowance=4500),
        _i("Wash basin", "White", allowance=2000),
        _i("Health faucet, angle cocks", brand="Parryware"),
    ]},
    {"title": "Doors and windows", "items": [
        _i("Main door", "7 ft × 3½ ft", brand="Padak wood"),
        _i("Main door fittings", "Brass mortise lock, 5\" brass hinges, tower bolt, door stopper", allowance=1500),
        _i("Bedroom doors", "Flush door, sunmica finish both sides"),
        _i("Bathroom doors", "WPC door"),
        _i("Bedroom and bathroom door fittings", "SS mortise lock, 5\" SS hinges, tower bolt, door stopper", allowance=750),
        _i("Windows", "Single shutter", brand="Padak wood"),
    ]},
    {"title": "Flooring and tiles", "items": [
        _i("Floor tiles", "2 × 2 joint-free tiles, per sq.ft", brand="Johnson", allowance=60),
        _i("Bathroom tiles", "Per sq.ft", allowance=45),
        _i("Bathroom wall tiles (dado)", "Glazed tiles up to 7 ft from floor"),
        _i("Staircase steps", brand="Green marble"),
        _i("Staircase hand rail", "SS hand rails"),
        _i("Terrace", "9\" × 9\" red press tiles"),
    ]},
    {"title": "Kitchen", "items": [
        _i("Platform", "24\" granite platform"),
        _i("Wall tiles above platform", "4 ft height"),
        _i("Sink and tap", "2 × 1½ SS sink, 1 swan neck tap"),
    ]},
    {"title": "Painting", "items": [
        _i("Inside walls", "Putty finish, premium emulsion", brand="Asian / Nippon"),
        _i("Outside walls", brand="Asian Apex"),
    ]},
]

TIER1_EXTRAS = [
    {"name": "Borewell", "note": "Not included", "rate_paise": None, "unit": ""},
    {"name": "Sump", "note": "Quoted separately by size", "rate_paise": None, "unit": ""},
    {"name": "Drainage and septic tank connection", "note": "Not included", "rate_paise": None, "unit": ""},
    {"name": "EB main board, meter, 3 phase, post wiring", "note": "Charged separately", "rate_paise": None, "unit": ""},
    {"name": "Tube lights, fans, ornamental fittings", "note": "Charged separately", "rate_paise": None, "unit": ""},
    {"name": "Water and electricity during construction", "note": "Supplied by the house owner", "rate_paise": None, "unit": ""},
    {"name": "Extra 5 A point", "note": "", "rate_paise": 800 * R, "unit": "per point"},
    {"name": "Extra 15 A point", "note": "", "rate_paise": 2000 * R, "unit": "per point"},
    {"name": "Extra AC point", "note": "", "rate_paise": 3000 * R, "unit": "per point"},
    {"name": "Cement (for extra work)", "note": "", "rate_paise": 450 * R, "unit": "per bag"},
    {"name": "Steel (for extra work)", "note": "", "rate_paise": 65 * R, "unit": "per kg"},
    {"name": "Bricks (for extra work)", "note": "", "rate_paise": 10 * R, "unit": "per brick"},
]


def default_tiers() -> list[dict]:
    base = {"sections": TIER1_SECTIONS, "extras": TIER1_EXTRAS}
    copy_note = "Copied from Tier 1. Change the brands, allowances and rate for this tier."
    return [
        {"name": "Tier 1 · Standard", "rate_per_sqft_paise": 1950 * R, "note": "From the Jan 2022 agreement. Update the rate and prices.", "seq": 1, **base},
        {"name": "Tier 2 · Premium", "rate_per_sqft_paise": 0, "note": copy_note, "seq": 2, **base},
        {"name": "Tier 3 · Luxury", "rate_per_sqft_paise": 0, "note": copy_note, "seq": 3, **base},
    ]
