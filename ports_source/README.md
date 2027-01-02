# jinsb ports

Tweaks ported to jinsb scripts, in one source.

In jinsb, add this address in the Sources tab, install the tweak, then choose the app in the Apps tab and tap Inject:

    https://raw.githubusercontent.com/Chr0mX/jinsb/main/ports_repo/repo.json

| tweak | app |
|---|---|
| BHTikTok++ | `com.ss.iphone.ugc.Ame` |
| BHTikTok++ (musically) | `com.zhiliaoapp.musically` |
| NeoFreeBird (turn X Lite off) | `com.atebits.Tweetie2` |
| WhatsApp Keep (keeps deleted and edited messages, opens view-once photos and videos again; the method names still to fill in) | `net.whatsapp.WhatsApp` |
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
everyone" and "apply an edit" methods into methods that do nothing (`always()`). Not tried on a device to the point of
seeing a message kept.

Which methods those are, is settled from WhatsApp's own method lists (jinsb's `_shortMethodDescription`, read on a 16 Pro, iOS
27.0.1), not guessed:

- **Delete:** `WAChatStorage internalRevokeMessages:triggeredByMessageWithID:onDate:outgoing:revokedByAdminUserJID:botPluginMessagesToDelete:skipExtraRevokeCommitTr...`
  is the method that applies a revoke to messages. It is the default (typed as its first words, `internalRevokeMessages:`;
  the tweak completes the selector from the class's description, which the log had cut off). Not proven to be the one that
  runs for an incoming revoke, and its `outgoing:` flag means it probably also runs for your own "delete for everyone",
  which then no longer disappears on your side. It has too many arguments to be watched with a hook, so it can only be
  turned off, not checked.
- **Edit:** not chosen. Candidates from the same list: `WAChatStorage attachMessageEdit:stanzaID:creationDate:hasExistingChatSessionTransaction:targetMessage:`
  and the `targetMessageForIncomingEditsWithIDs:...` family. Use "Log the calls" to see which run.

Settings (no rebuild needed): the class and selector of each pair (a selector may be typed in full or by its first words; `+Name`
for a class method), "Find the methods" (for each class in "Classes to look at": how its description begins and, for
revoke, delete, recall, remove, edit and your own "More words", the lines with the word, methods by selector), and "Log the
calls": hooks that only pass the call on for the void methods with arguments that mention revoking or editing, in those
classes. The engine then writes "first call of ..." (main thread) or "is also called on other threads" the first time each
runs: delete and edit a message from another phone and read the order in the Log tab.

1.14: view once, with real names. The 1.13 device log lists, on `WAMessage`, `isViewOnceOpened`, `isViewOnceExpired`, `isPastViewOnceWindow`, `markViewOnceMessageExpiredIfPossible`, `setViewOnceMessageExpirationDate:postUpdateNotification:`, `setViewOnceDefaultExpiration`, `setViewOnceCount:`, and on `WAChatStorage` `deleteExpiredViewOnceContent:completion:`. The "Log the calls" trace of a view-once message showed `setViewOnceDefaultExpiration`, `setViewOnceMessageExpirationDate:...`, then `setViewOnceCount:`, `markViewOnceMessageExpiredIfPossible` and `setViewOnceMessageExpirationDate:...` again (the log does not say whether that was the arrival or the opening of the message). The defaults are now: `markViewOnceMessageExpiredIfPossible` and `setViewOnceCount:` do nothing, `isViewOnceOpened` and `isViewOnceExpired` answer 0. A selector field may hold several selectors separated by commas. The trace no longer adds the `ephemeral` methods (they used up the 80-method limit and hid `WAChatStorage` ones); the limit is 100. `deleteExpiredViewOnceContent:completion:` is not turned off (it takes a completion block that would never be called). Untested on a device.

1.13: view once. Two new pairs of settings, empty because no WhatsApp method list naming the view-once handling has been read yet: the method that marks a view-once photo or video as opened (turned into one that does nothing, so the message stays unopened and can be opened again) and, optionally, the getter of an "already opened" answer (turned into one that answers 0). "Find the methods" now also searches for `viewonce`, `ephemeral` and `opened`, and "Log the calls" also watches methods with `viewonce` or `ephemeral` in the name. Pick the method from the log of a device, as for the delete. Not known yet: whether the phone still has the media after the first opening, and whether the sender is told it was opened; the tweak does not touch either. Untested on a device.

1.12: the 1.11 device test worked (the chat shows the new text with the old one under it), so "Edits: add the old text under the new one" is on by default and is no longer marked experimental.

1.11: the 1.10 test showed `-[WAMessage setText:]` does not exist (the text is a Core Data property and the edit is merged in from a Core Data thread, so no setter runs on the main thread). The keeper now remembers each message's text the first time it sees the message (`setTextContainsURLs:` and `setShouldShowEditedIndicatorTransient:` run when a message loads or arrives). At the start of an edit the remembered text is the old one; when the edit is finished it is added under the new one. The log says whether a remembered text was found (`remembered text … DIFFERENT from now`). Messages never seen before the edit cannot be kept this way. Untested on a device.

1.10: the 1.9 probe read the same value in every place at the start and at the end of an edit (6 characters, same first and last character, in all runs), so the new text is already written before `setEditStanzaID:` runs and the old text is gone by then. The keeper now hooks the generated `-[WAMessage setText:]`, reads the text before the write and, when a received message gets a different text, adds the old one under the new one (own messages and first writes are left alone). If that setter cannot be hooked the log says so.

1.9: the 1.8 device test showed `text` and `textForSearchIndex` unchanged at the end of the edit and on six later indicator refreshes, so the new text is stored somewhere else. The edit log lines now end with a probe of more places that could hold the text (`text`, `textForSearchIndex`, `a2uiFallbackTextForTextMessage`, `richResponseContentText`, `messageInfo`, `revokedModel`, `textForCopying:`), each as a length and a small fingerprint, so the start and the end of an edit can be compared. The call trace no longer hooks methods with `inContext:` (they run on Core Data threads; hooking them ended the app in one test).

1.8: the first clean device test of 1.7 showed that when an edit from another phone finishes (`removePendingEdit`), the message's `text` and `textForSearchIndex` still hold the old text (`NOT changed`), so the new text is stored or applied somewhere else or later. The keeper now keeps that message and looks again on the next `setShouldShowEditedIndicatorTransient:` and `setHasPendingEdit:` calls (up to 8 looks, each one logged with `CHANGED` or `same`); if `text` has changed by then it adds the old text under it.

1.7: the edit keeper now writes a line for every step (`keep edited text: an edit starts, text N chars, search text N chars`, `the edit is in, same message true, text N chars, changed | NOT changed`, and why a text is not readable), because in the first device test of 1.6 nothing was written and it could not be told why. "Log the calls" no longer wraps the keeper's two methods or jinsb's renamed originals (`rl_orig_...`).

1.6: edits. The log of an edit from another phone (iOS 27.0.1) shows the order on the edited message: `setEditStanzaID:withTimestamp:`,
`setLatestEditServerDeliveryDate:`, `setLatestEditStoreTimestampMicroseconds:`, `setHasPendingEdit:`, `setTextContainsURLs:` (the new text is in place),
`removePendingEdit`. WhatsApp's method list has no text setter on `WAMessage` (only `setTextContainsURLs:`), so the edit cannot be switched off
like the delete. The new setting "Edits: add the old text under the new one (experimental)" reads the text at `setEditStanzaID:` and writes the old
text under the new one at `removePendingEdit`, through key-value coding on the message. Off by default; tested only against a mock of the script
runtime, not on a device; it changes stored text, so try it in one chat first.

1.5: "Log the calls" now also takes the setters and the methods that return a value (not the getters: names that begin with
is, has, can, should, current ...) and numbers the first three calls of each as `call N: -[Class selector]`, so the order in
which an edit goes through WhatsApp can be read. In the log of a test edit no edit method fired at all: either it arrived
while jinsb was not answering (the "[HOOK] the app had opened the gate" lines: keep jinsb open on the screen while testing),
or it goes through a class that is not in "Classes to look at", or through a method that is called off the main thread and
so only shows as "is also called on other threads".

It does not mark kept messages as deleted. View once photos and videos are handled by the settings added in 1.13 (off until
their two methods are filled in). Turning a handler off can leave WhatsApp's own
state out of step with the server: try it on a chat that matters little.
