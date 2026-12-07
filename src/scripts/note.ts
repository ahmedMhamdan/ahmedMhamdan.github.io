// A note for whoever opens the browser's developer tools: the back panel of the radio. Printed once per page.
import type { StationInfo } from '../lib/dial';
import { ui } from '../lib/ui';

const BADGE = 'background:#0b0a0a;color:#ff3b1f;font:700 13px ui-monospace,monospace;padding:3px 8px;border-radius:3px';
const TEXT = 'font:13px system-ui,sans-serif;line-height:1.5';

export function backPanel(current: StationInfo, stations: StationInfo[]) {
  const contact = stations.find((s) => s.id === 'contact');
  const lines: string[] = [...ui.backPanel, ui.backPanelManual.replace('{url}', location.origin + ui.manualPath)];
  if (contact) lines.push(ui.backPanelHire.replace('{freq}', contact.freq.toFixed(1)).replace('{url}', location.origin + contact.path));
  console.info(`%cFM ${current.freq.toFixed(1)} MHz%c ${lines.join('\n')}`, BADGE, TEXT);
}
