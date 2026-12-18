# CORE-653: Reset all client state on logout and user switch

Audit finding: logout only reset the auth store. Module-level state (notifications, partner resources,
document inbox, platform/doctor-panel flags, record preview, report flag, role preview, entity cache sync time)
survived the SPA navigation to /login, so the next person on a shared device could see the previous user's state.

## Acceptance criteria

- AC1: After a user signs out, the notification list and counters, partner resources, document inbox, report flag and record preview are empty.
- AC2: After sign-out, the platform-admin and doctor-panel flags are off and are loaded again for the next user.
- AC3: After sign-out, the admin "view as" role preview is cleared.
- AC4: When a different user signs in directly, the previous user's state is gone as well.
- AC5: A plain page reload (initial user) keeps nothing extra cleared and does not run a reset.
- AC6: A response that arrives after sign-out does not refill the emptied state, and the next user's first load fetches fresh data instead of reusing the previous user's cache.

## Notes

- One registry, `onSessionReset(fn)` in `utils/sessionReset.ts`; each singleton registers its own reset next to its state.
- Tenant config is not reset: it is tenant-level, not user data, and is reloaded by the layout.
