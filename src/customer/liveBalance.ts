// Only the already signed-in production tab reads the authenticated balance API.
// No credentials, customer identifiers, ledger entries or payment data cross this channel.
const target = 'http://127.0.0.1:5173';
export const canLink = ['https://nahealth.in', 'https://www.nahealth.in'].includes(location.origin)
  && new URLSearchParams(location.search).get('localView') === '1';

export type Balance = { currencyCode: string, availableBalance: string | number, reservedBalance: string | number };

export function openViewer(onReady: (code: string) => void, onEnd: (message: string) => void) {
  const popup = window.open(target + '/live-wallet.html#connect', '_blank');
  if (!popup) { onEnd('Allow pop-ups for nahealth.in and try again.'); return; }
  popup.opener = null;
  let channel: MessagePort | null = null;
  let confirmed = false;
  let closed = false;
  let attempts = 0;
  let expected = '';
  const stop = (message = '') => {
    if (closed) return;
    closed = true;
    window.clearInterval(timer);
    window.clearTimeout(timeout);
    window.removeEventListener('pagehide', leave);
    channel?.postMessage({ type: 'end' });
    channel?.close();
    channel = null;
    onEnd(message);
  };
  const leave = () => stop();
  let timeout = window.setTimeout(() => stop('Pairing expired. Connect again if needed.'), 90000);
  const timer = window.setInterval(() => {
    if (popup.closed) return stop('Local wallet closed.');
    if (expected) return;
    if (++attempts > 25) return stop('Start the local wallet on 127.0.0.1:5173, then reconnect.');
    channel?.close();
    const { port1, port2 } = new MessageChannel();
    channel = port1;
    port1.onmessage = ({data}) => {
      if (closed || channel !== port1) return;
      if (data?.type === 'end') return stop('Local view disconnected.');
      if (!expected && data?.type === 'ready' && typeof data.code === 'string' && /^\d{6}$/.test(data.code)) {
        expected = data.code;
        onReady(expected);
      }
    };
    popup.postMessage({type: 'nahealth:connect'}, target, [port2]);
  }, 600);
  window.addEventListener('pagehide', leave);
  return {
    confirm(code: string) {
      if (!expected || code !== expected || closed) return false;
      if (confirmed) return false;
      confirmed = true;
      window.clearTimeout(timeout);
      timeout = window.setTimeout(() => stop('Local view expired. Connect again if needed.'), 600000);
      return true;
    },
    publish(balance?: Balance) {
      if (!confirmed || closed) return;
      if (!balance || balance.currencyCode !== 'INR') {
        channel?.postMessage({type:'unavailable'});
        return;
      }
      channel?.postMessage({type:'balance', available: balance.availableBalance, reserved: balance.reservedBalance});
    },
    stop
  };
}
