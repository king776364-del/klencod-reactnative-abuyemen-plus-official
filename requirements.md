# Requirements for واتساب أبو يمن بلس

## Product
Arabic RTL messaging app (Expo / React Native + Express/tRPC + MySQL). Own visual identity («نعناع حديث»), not a copy of WhatsApp assets.

## Current scope (production build)
- Real sign-in through the Manus OAuth portal (Google or email, email verified by the portal). No demo mode, no preview OTP.
- After first sign-in the user picks a unique username (+ display name, optional unverified phone).
- People are found only by exact username. Conversations are one-to-one between two real accounts.
- Messages are stored in MySQL (`conversations`, `direct_messages`). Every procedure checks that the caller is a participant of the conversation.
- Near-real-time delivery by polling (3 s in an open chat, 5 s for the list). No push notifications, media, calls, groups or statuses yet.
- Account deletion in Settings removes the user and all their data (cascade).

## Limits that must stay honest
- No end-to-end encryption; do not claim it until implemented and reviewed.
- Phone number is self-reported and never used for identity or search (no SMS provider connected).
- Never expose another user's email or phone through the API (`publicUser` only returns id, name, username).
