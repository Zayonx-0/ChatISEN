import subprocess
import sys
import kit
import figs_a
import figs_b

OUT = "/Users/zayonx/Documents/Cours/DEVOPS/ChatISEN-rapport-final/docs/report/figures"
FIGS = {
    "fig01-vue-ensemble": figs_a.fig01,
    "fig02-modules": figs_a.fig02,
    "fig03-message-temps-reel": figs_a.fig03,
    "fig04-appels": figs_a.fig04,
    "fig05-livraison": figs_b.fig05,
    "fig06-securite": figs_b.fig06,
    "fig07-supervision": figs_b.fig07,
    "fig08-tests": figs_b.fig08,
    "fig09-donnees": figs_b.fig09,
    "fig10-reprise": figs_b.fig10,
    "fig11-chronologie": figs_b.fig11,
    "fig12-couverture": figs_b.fig12,
}
only = sys.argv[1:]
for name, fn in FIGS.items():
    if only and not any(o in name for o in only):
        continue
    kit.WARN.clear()
    W, H, body, desc = fn()
    svg = kit.svg(W, H, body, desc)
    p = f"{OUT}/{name}.svg"
    open(p, "w", encoding="utf-8").write(svg)
    subprocess.run(["rsvg-convert", "-w", "2000", "-b", "white", p, "-o", f"{OUT}/{name}.png"], check=True)
    print(name, W, H, "warn:", kit.WARN)
