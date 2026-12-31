# BHTikTok++ for jinsb

A port of [BHTikTok++](https://github.com/raulsaeed/BHTikTokPlusPlus) (commit 6add794) as a jinsb source.

In jinsb, add this address in the Sources tab, install the package for your TikTok's bundle id, then choose TikTok
in the Apps tab and tap Inject:

    https://raw.githubusercontent.com/Chr0mX/jinsb/claude/funny-bohr-enahqu/bhtiktok_repo/repo.json

After a change, raise "version" in both `package.json` files and rebuild:

    tools/make_source.py bhtiktok_source -o bhtiktok_repo

## Limits

- Not tried on a device. The TikTok classes and methods are upstream's; upstream names no TikTok version. What a build
  does not have is written to jinsb's log.
- Changing the region, "no watermark" for TikTok's own Save video and "always upload in HD" setters are hooks, and a
  script's hook only runs on the app's main thread. TikTok asking on another thread gets the real value.
- Upload region, watermark, upload in HD, skipping cards and region stay hooked until TikTok is closed; with the setting
  off the call is passed on.
- The two method names tried for "Copy description" are guesses, not from upstream.
