# NeoFreeBird for jinsb

A port of [NeoFreeBird](https://github.com/NeoFreeBird/app) (commit 04a0c26) as a jinsb source, for X
(`com.atebits.Tweetie2`). GPL-3.0, like the original (see `LICENSE`).

In jinsb, add this address in the Sources tab, install NeoFreeBird, then choose X in the Apps tab and tap Inject.
Turn X Lite off: both filter the timeline.

    https://raw.githubusercontent.com/Chr0mX/jinsb/claude/funny-bohr-enahqu/neofreebird_repo/repo.json

After a change, raise "version" in `package.json` and rebuild:

    tools/make_source.py neofreebird_source -o neofreebird_repo

## Different from the original

- Download: long-press a post's Share button. All its videos and GIFs are saved in the highest mp4 quality and the
  share sheet opens. There is no quality menu, no audio only, no GIF conversion, no HLS (the original uses FFmpeg).
- Confirmations: the same tap has to come twice. "Confirm replies" covers the reply bar, not the composer's Post button.
- "Premium features inside the app" is a setting here (always on in the original), off by default.
- Settings are those of the jinsb package; the NeoFreeBird settings screen is not there.

## Not ported

A script cannot pass a block, create a class, call a C function or act before the app has launched, so these are
missing: app lock, themes and accent colours, Dim theme, fonts, tab bar editor and labels, app icons, Twitter names,
launch screen, refresh and send sounds, Liquid Glass, iPad split view and margins, web login and web reply, Tenor,
account location and creation date, copy profile info, save post as image, voice message download, default Following
tab, forced left-to-right, reply sorting, settings export, tap to pause, video timestamp, quote counts, the "Videos
for you" and conversation order repairs, and ads inside the full screen video feed.

The age verification bypass is left out on purpose.

## Limits

- Not tried on a device. The X classes, methods and feature switches are the original's; what your X lacks is written
  to jinsb's log.
- A script's hook only runs on the app's main thread: where X asks on another thread, it gets its own answer.
- Feature switch overrides hook something X reads very often; expect slower scrolling with them on.
- Hooks stay until X is closed; with their setting off the call is passed on.
