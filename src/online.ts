// The line between two players: a room on Supabase Realtime. Nothing is stored there, messages only pass through.
/** From the project's API settings. The publishable key is made to be public; without the two there are no games against friends. */
const HOST: string = 'https://wsdxahyszckqhohoanch.supabase.co', KEY: string = 'sb_publishable_LaZ-v9dSfBrltP6iq-47Hg_WGOwidWC';
export const canMeet = !!HOST || import.meta.env.DEV;

export interface Line { send(message: unknown): void; readonly up: boolean; close(): void }

export async function connect(room: string, hear: (message: unknown) => void, changed: () => void): Promise<Line> {
  if (!HOST) { // while developing: two tabs of the same browser
    const c = new BroadcastChannel(`duel2-${room}`);
    c.onmessage = (e) => hear(e.data);
    return { send: (m) => c.postMessage(m), up: true, close: () => c.close() };
  }
  const { RealtimeClient } = await import('@supabase/realtime-js');
  const client = new RealtimeClient(`${HOST.replace(/^http/, 'ws')}/realtime/v1`, { params: { apikey: KEY }, heartbeatIntervalMs: 4000 });
  const channel = client.channel(`duel2-${room}`, { config: { broadcast: { self: false } } });
  let up = false;
  channel.on('broadcast', { event: 'm' }, ({ payload }) => hear(payload)).subscribe((status) => { up = status === 'SUBSCRIBED'; changed(); });
  return {
    send(m) { if (up) void channel.send({ type: 'broadcast', event: 'm', payload: m as Record<string, unknown> }); },
    get up() { return up; },
    // A last goodbye may still be on its way.
    close() { setTimeout(() => { void client.removeChannel(channel).finally(() => client.disconnect()); }, 400); },
  };
}
