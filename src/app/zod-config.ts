import { z } from 'zod';

// strict CSP（script-src 'self'）の下では eval / new Function が禁止されるため、
// Zod v4 の JIT コンパイルを無効化して通常のインタプリタ評価のみを使う。
z.config({ jitless: true });
