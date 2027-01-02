# jinsb ports

Tweaks ported to jinsb scripts, in one source.

In jinsb, add this address in the Sources tab, install the tweak, then choose the app in the Apps tab and tap Inject:

    https://raw.githubusercontent.com/Chr0mX/jinsb/main/ports_repo/repo.json

| tweak | app |
|---|---|
| BHTikTok++ | `com.ss.iphone.ugc.Ame` |
| BHTikTok++ (musically) | `com.zhiliaoapp.musically` |
| NeoFreeBird (turn X Lite off) | `com.atebits.Tweetie2` |
| WhatsApp Keep (keeps deleted and edited messages; two method names still to fill in) | `net.whatsapp.WhatsApp` |
| X Essentials: just no ads, no sponsored posts, video download, no sensitive warnings (use it or NeoFreeBird, not both) | `com.atebits.Tweetie2` |

After a change, raise "version" in the `package.json` of the tweak (both TikTok ones share one script; X Essentials has its own) and rebuild:

    tools/make_source.py ports_source -o ports_repo

## BHTikTok++

A port of [BHTikTok++](https://github.com/raulsaeed/BHTikTokPlusPlus) (commit 6add794) as a jinsb source.

### Limits

- Not tried on a device. The TikTok classes and methods are upstream's; upstream names no TikTok version. What a build
  does not have is written to jinsb's log.
- Changing the region, "no watermark" for TikTok's own Save video and "always upload in HD" setters are hooks, and a
  script's hook only runs on the app's main thread. TikTok asking on another thread gets the real value.
- Upload region, watermark, upload in HD, skipping cards and region stay hooked until TikTok is closed; with the setting
  off the call is passed on.
- The two method names tried for "Copy description" are guesses, not from upstream.

## NeoFreeBird

A port of [NeoFreeBird](https://github.com/NeoFreeBird/app) (commit 04a0c26) as a jinsb source, for X
(`com.atebits.Tweetie2`). GPL-3.0, like the original (see `tweaks/NeoFreeBird/LICENSE`).

### Different from the original

- Download: long-press a post's Share button. All its videos and GIFs are saved in the highest mp4 quality and the
  share sheet opens. There is no quality menu, no audio only, no GIF conversion, no HLS (the original uses FFmpeg).
- Confirmations: the same tap has to come twice. "Confirm replies" covers the reply bar, not the composer's Post button.
- "Premium features inside the app" is a setting here (always on in the original), off by default.
- Settings are those of the jinsb package; the NeoFreeBird settings screen is not there.

### Not ported

A script cannot pass a block, create a class, call a C function or act before the app has launched, so these are
missing: app lock, themes and accent colours, Dim theme, fonts, tab bar editor and labels, app icons, Twitter names,
launch screen, refresh and send sounds, Liquid Glass, iPad split view and margins, web login and web reply, Tenor,
account location and creation date, copy profile info, save post as image, voice message download, default Following
tab, forced left-to-right, reply sorting, settings export, tap to pause, video timestamp, quote counts, the "Videos
for you" and conversation order repairs, and ads inside the full screen video feed.

The age verification bypass is left out on purpose.

### Limits

- Not tried on a device. The X classes, methods and feature switches are the original's; what your X lacks is written
  to jinsb's log.
- A script's hook only runs on the app's main thread: where X asks on another thread, it gets its own answer.
- Feature switch overrides hook something X reads very often; expect slower scrolling with them on.
- Hooks stay until X is closed; with their setting off the call is passed on.

## X Essentials

A small cut of the NeoFreeBird port above, GPL-3.0 (see `tweaks/XEssentials/LICENSE`): "No ads" removes Google ads and
tells X not to ask for promoted content; "No sponsored" removes promoted posts, trends and events from every timeline;
download and the sensitive media warnings work as in NeoFreeBird. "Also switch off X's ad features" is NeoFreeBird's
feature switch override for the `ssp_ads_*` switches only, off by default because it can slow scrolling. The ads
inside the full screen video feed are not covered. Not tried on a device.

The post behind a download is read from the model's `status` getter; when a model has none, the log lists its methods that
mention status, entities or media (once per class), so the right one can be added. 1.1 of X Essentials and NeoFreeBird
no longer dump an object's ivars (upstream reads an ivar named `status`): that call prints every value and can be heavy.

## WhatsApp Keep

Keeps messages the sender deleted or edited, with their photos and videos, by turning WhatsApp's own "apply a delete for
everyone" and "apply an edit" methods into methods that do nothing (`always()`). Not tried on a device.

**The two method names are not in this package.** None came with the request and WhatsApp's names change between its
versions, so the settings hold a class and a selector for each, and a part with an empty pair does nothing (the log says so).
To find them:

1. In the settings turn on "Find the methods", and in "Classes to look at" list classes you suspect. The default names are
   guesses only. Inject, open the Log tab: for every class that exists the log lists the lines of its description about deleting, revoking,
   recalling, removing or editing (properties too), or says the class does not exist. 1.1 fixed a "Maximum call stack size
   exceeded" that 1.0 gave for big classes such as `WAMessage` and `WAChatStorage`; 1.2 wrote a line for every stage (a status line at the start,
   "looking at", one per class, "done"), so an empty log means the script is not running. 1.2's regular expression found no
   line in two descriptions of 231256 and 148307 characters, which looked wrong for classes of that size; 1.3 therefore logs what
   a description begins with and, for each of the words revoke, delete, recall, remove and edit, the lines that contain it
   (plain string searches inside the app), or "not found".
2. To look wider, launch jinsb with `inject cmd`, write `enter net.whatsapp.WhatsApp` and then `app cls("Name")._shortMethodDescription()`
   into `Documents/rl_cmd.txt` (see `source_template/README.md`). The class that handles the incoming "revoke" message of a
   chat is the one to look for; delete a message on the other phone while `apphooks` is on to see which hooks fire.
3. Type the class (`+Name` for a class method) and the selector with its colons into the settings. A wrong pair does
   nothing or is reported; a right one keeps the message. Check with a chat that matters little first: turning a handler off
   can leave WhatsApp's own state out of step with the server.

It does not mark kept messages as deleted, and it does nothing about one-time (view once) photos: the sender chose that they
can be seen once and not kept, and this package leaves that choice alone.
