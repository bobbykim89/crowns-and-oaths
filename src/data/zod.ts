import { z } from 'zod'

// Zod probes for eval (`new Function`) to speed up object parsing. Our CSP forbids eval, so the probe would
// be a policy violation on every start-up. Jitless mode skips it; our data is parsed once, so speed is moot.
// Every schema imports z from here, so the setting is in place before any of them parses.
z.config({ jitless: true })

export { z }
