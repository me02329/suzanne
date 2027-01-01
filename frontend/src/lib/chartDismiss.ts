/**
 * Ferme la bulle de détail d'un graphique dès qu'on appuie ailleurs. recharts
 * ne la ferme que lorsque la souris quitte le graphique ; au doigt, après un
 * glissé, rien ne le lui signale et elle restait affichée jusqu'au prochain
 * appui sur le graphique. On lui envoie cette sortie. Retourne de quoi arrêter.
 */
export function dismissChartTooltips(): () => void {
  const onPointerDown = (event: PointerEvent) => {
    for (const chart of document.querySelectorAll('.recharts-wrapper')) {
      if (event.target instanceof Node && chart.contains(event.target)) continue;
      chart.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }));
    }
  };
  document.addEventListener('pointerdown', onPointerDown, true);
  return () => document.removeEventListener('pointerdown', onPointerDown, true);
}
