// Once or twice during a quiet visit, one of the corkboard prints gives way on its
// pushpin under gravity and settles a couple of degrees askew until straightened.
export default function pinnedPrintsCharm(desk) {
  let slips = 0;
  desk.every(65000, 120000, () => {
    if (slips >= 2 || desk.reduced()) return;
    if (desk.slipPrint()) slips++;
  });
}
