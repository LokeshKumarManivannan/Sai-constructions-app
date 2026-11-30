"""The steps inside each kind of work, in build order. The owner taps the step the site is on now;
earlier steps count as done. Labels live in the app (work.step_<key>)."""

from app.models import Trade

STEPS: dict[Trade, list[str]] = {
    Trade.civil: ["marking", "foundation", "basement", "columns_gf", "slab_gf", "brickwork_gf", "slab_ff", "brickwork_ff",
                  "slab_sf", "brickwork_sf", "plastering", "flooring"],
    Trade.plumbing: ["pipes_concealed", "tanks", "sanitary_fittings"],
    Trade.electrical: ["conduits", "wiring", "switches_fittings"],
    Trade.carpentry: ["frames", "doors_windows", "wardrobes_kitchen"],
    Trade.painting: ["putty_primer", "first_coat", "final_coat"],
}
