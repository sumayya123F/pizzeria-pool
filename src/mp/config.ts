// Online multiplayer settings. The Supabase URL and publishable key are PUBLIC by design (they ship to every
// browser) and are shared with Sunday Driver; every Pizzeria Pool channel is prefixed `pp-room-` so the two
// games never meet on the same channel. Never put a secret key (sb_secret_…) or a service_role key here.

export const SUPABASE_URL = 'https://pwzovfvdlqorsrejgqgm.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_KrqBIUI_JSA2mUn7TOXjQQ_hG7Aq3HB';
/** Realtime websocket endpoint for the project. */
export const REALTIME_URL = SUPABASE_URL.replace(/^http/i, 'ws') + '/realtime/v1';

/** Supabase channel name = prefix + room code, e.g. `pp-room-BXQK`. */
export const CHANNEL_PREFIX = 'pp-room-';
/** BroadcastChannel name prefix for same-browser (several tabs) play. */
export const LOCAL_CHANNEL_PREFIX = 'pp-local-room-';
/** BroadcastChannel name prefix for the mesh (tabs + nearby devices) link between this browser's tabs. */
export const MESH_CHANNEL_PREFIX = 'pp-mesh-room-';
/** Broadcast event name used for every room message. */
export const BROADCAST_EVENT = 'm';

/** Most players in one room; later joiners see the 'full' status. */
export const MAX_PLAYERS = 12;

/** Room codes: 4 letters, consonants only (no vowels means no accidental words) and no I/L/O lookalikes. */
export const CODE_LENGTH = 4;
export const CODE_ALPHABET = 'BCDFGHJKMNPQRSTVWXZ';

/** Longest player name (after cleanup). */
export const NAME_MAX = 16;
/** Open tickets (not yet served) one customer may have at once. */
export const MAX_OPEN_PER_CUSTOMER = 3;
/** Open tickets in the whole room. */
export const MAX_OPEN_TICKETS = 20;
/** Rated tickets kept for show; older ones are pruned. */
export const KEEP_RATED = 8;
/** Served-but-not-yet-rated tickets kept (oldest pruned first)… */
export const KEEP_SERVED = 12;
/** …and for at most this long before they count as finished and are pruned. */
export const SERVED_TTL_MS = 10 * 60_000;
/** Kitchen feed lines kept. */
export const FEED_MAX = 20;
/** Most chefs listed on one ticket. */
export const MAX_CHEFS_PER_TICKET = 8;
/** Most pieces on one pizza (a big hand-made pizza has ~100). */
export const MAX_PIECES = 400;
/** Most ops accepted in one edit message. */
export const MAX_OPS_PER_EDIT = 300;

/** Host broadcast pacing: token bucket refilled at HOST_RATE messages/s, holding up to HOST_BURST. */
export const HOST_RATE = 8;
export const HOST_BURST = 3;
/** Session timer tick. */
export const TICK_MS = 125;
/** A non-host chef's pizza edits are batched and sent at most this often. */
export const EDIT_FLUSH_MS = 250;
/** A host sends a full state (all pizzas) at most this often. */
export const FULL_SYNC_MIN_MS = 1000;
/** A client with no state from the current host asks again this often. */
export const SYNC_RETRY_MS = 2000;
/** A newly elected host with no state waits this long for the old state to be handed over. */
export const HANDOVER_MS = 1500;
/** Delivery car updates are sent at most this often (~5 Hz). */
export const CAR_MS = 200;
/** Driving together: a car update at most this often (8 Hz); a honk goes out at once. */
export const DRIVE_MS = 125;
/** Other players' cars are shown this far in the past, so there are two updates to glide between. */
export const DRIVE_DELAY_MS = 220;
/** After the last update, a car keeps rolling on its own for at most this long. */
export const DRIVE_EXTRAP_MS = 450;
/** A car nobody has heard from for this long has driven off. */
export const DRIVE_TIMEOUT_MS = 4000;
/** One emote per player per this long. */
export const EMOTE_COOLDOWN_MS = 1500;
/** Longest chat line between players, and one line per player per this long. */
export const SAY_MAX = 120;
export const SAY_COOLDOWN_MS = 800;
/** Emotes anyone may send. */
export const EMOTES = ['Hi!', 'Ha ha!', 'Nice!', 'Love it', 'Pizza!', 'On fire!', 'Yum!', 'Well done!'] as const;

/** Pizza updates are packed into messages of about this many bytes (Realtime caps a message at 64 KB+). */
export const MSG_BUDGET = 24_000;
/** Hard ceiling every message must stay under. */
export const MSG_MAX = 48_000;

/** Local (BroadcastChannel) presence: heartbeat period and how long a silent tab stays listed. */
export const LOCAL_HEARTBEAT_MS = 1000;
export const LOCAL_PRESENCE_TIMEOUT_MS = 3500;
/** Supabase: time Presence gets to deliver who was here first before deciding if the room is full. */
export const PRESENCE_SETTLE_MS = 700;
/** Supabase: wait before re-creating a channel after an error. */
export const RECONNECT_MS = 4000;

/** Order numbers: the first one a room gives out (then up to 99 and round to 1). */
export const FIRST_ORDER_NO = 21;
/** After calling a number, a chef can hand the order over without an answer once this long has passed. */
export const CALL_WAIT_MS = 15_000;

/** AI customers: at most this many in the shop at once, and the wait between one walking in and the next. */
export const BOT_MAX = 3;
export const BOT_GAP_MS: readonly [number, number] = [9_000, 22_000];
