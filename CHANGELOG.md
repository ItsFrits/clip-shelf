# Changelog

All notable changes to Clip Shelf. Newest first.

## Unreleased

## 0.14.0

### Added
- Rank mode can play only the marked part of a clip, from its begin to its end mark. It is on by default, has its own switch at the top of the rank screen, and the bar under each video shows the part.
- Rank meter under the two videos in rank mode. It shows the whole order as a row of thumbnails with their numbers: the clip you are comparing with is bigger, clips that can no longer be the place are grey and smaller, and a marker shows where the new clip can still land. The row scrolls along with every question, and a thin overview strip above it shows the whole project in one look. Click or drag in the strip to scroll the row.
- A clip that just got its place shows a green border with Placed at 12.
- Click a thumbnail in the part that is still possible to compare the new clip with that clip instead.
- Not sure (N, or the button) compares the new clip with a neighbour of the clip you are looking at, and goes on to the next neighbour when pressed again. Nothing is ruled out until you answer. Undo goes back through these too.
- Settings, Playback & editor: choose what the rank meter shows (Thumbnails, Stripes only or Off) and how big the thumbnails are. The mode can also be changed on the rank screen.

## 0.13.0

### Added
- Montage marks. Mark per clip where the part for your montage begins and ends ([ and ]), where the goal is (G) and any highlights (H). They show on the seek bar, where you can drag them, and in a list under it. Your video files are not changed.
- Tags on moments. A highlight asks for a tag, and Shift+H places one with the same tag as the last time. A clip with five flip resets shows Flip reset ×5.
- Notes on highlights and goals, like "pass" or "shot", without making a tag for it. Notes you used before are suggested, the search finds them and the montage file has them.
- Only play marked part (Shift+O) keeps the video between begin and end, also when you skip or drag the bar. Loop and Play next clip automatically then work on that part. Ctrl and the left or right arrow jump from mark to mark.
- Redo, with Ctrl+Y or Ctrl+Shift+Z, or with the Redo button in the message after Undo.
- Projects show which clips have marks and how long the marked part is. The Order tab adds those up from the best clip down, and Next without marks takes you through the clips that are left.
- Export for montage saves a file with the clips of a project and their marks, for a script that puts the montage together.
- Jump 5 seconds back or forward in the player, with two new buttons or Shift and the left or right arrow.
- Turn the sound off while ranking, with a button or the M key. It is the same switch as Mute everything in the player.
- The publish window has a Make the new project active checkbox for the project that gets the clips you did not use.

### Changed
- In the player, Space now stops and goes back to where playing started, like in many video editors. Enter pauses and later goes on from there. You can change both under Settings, Hotkeys.
- Pressing P on a clip that is already in the active project takes it out again. With several clips selected, they are only taken out when all of them are in it.
- Publishing a project ends it as your active project.

### Fixed
- Esc with a list of tags open closes the list, not the clip. In the selection bar it closes the popup and keeps your selection.
- The playback speed stays when you go to another clip.
- Undo after taking clips out of a project puts them back in their old place, also in the order.

## 0.12.0

### Added
- Clip Shelf runs on Linux. Every release has an AppImage next to the Windows installer, and it updates itself like the Windows app does. On Linux the app says "trash" instead of "recycle bin".

## 0.11.0

### Added
- New tags start with a capital letter. Names with a capital of their own, like iOS or xD, stay as you type them. You can turn this off under Settings, Tags. Existing tags do not change.
- Settings, Folders has an Open button per folder.
- Press Delete in the player to move the open clip to the recycle bin. You are asked to confirm, and the key can be changed under Hotkeys.
- The logo moves now. Its clips drop onto the shelf while the app starts and while a lot of new clips are being read, jump when you publish a project, and doze off when you have not touched the app for a few minutes. All of this follows the Animations settings.

### Fixed
- Show in folder scrolls to the clip. In folders with thousands of files, Explorer often selected it without scrolling to it.
- The count in the player ("Clip 3 of 20 in this view") and the previous and next buttons no longer include clips you deleted.
- Deleting the last clip in the player goes to the clip before it instead of back to the library.
- Settings, Tags no longer counts the tags of clips that are not in your library.
- Text you typed in the tag field no longer stays there when you go to another clip. The selection bar also forgets a typed project name and an open menu.
- "Play next clip automatically" waits while you are typing a tag or a note: the clip plays again until you are done.
- Arrow up on the first tag suggestion goes to the last one, arrow down on the last to the first, and the list scrolls along.
- The space between the filter chips and the clips stays when you scroll, also on the Order tab and the Projects page.
- Messages at the bottom move above the selection bar and the bar on the Order tab, so they no longer cover buttons like Place at #. Every message has a button to close it.
- The Projects and Home buttons at the top keep their name for screen readers in a narrow window, and they and the Settings button have a tooltip.

## 0.10.0

### Changed
- Clip Shelf has its own logo: clips on a shelf. You see it on the installer, the shortcuts, the window and the taskbar, at the top left of the app, on the loading screen, and while you drag a clip that has no thumbnail yet. Windows can keep showing the old icon for a while after the update.

### Fixed
- The app no longer slows to a crawl while new clips are being read, for example when you start it after a gaming session, and the window stays movable. This hurt most in libraries with thousands of clips.
- Watching your folders for new clips is much lighter: it is ready right away after starting, and it uses far less of your processor while your recorder writes into a folder.

## 0.9.0

### Added
- Rank mode: the Rank button on the Order tab puts clips in order by comparing two at a time. It ranks the clips you selected, or every clip that has no place yet. A video plays when you click it, with all its audio tracks at the volumes you set for its folder, and pauses when you click it again. The two are separate, so you can also play both at once. Each has a progress bar to jump back and watch the shot again. Press Left or Right for the better clip, Down when they are equal, Up to skip, Ctrl+Z to go back one answer and Esc to stop. The new keys can be changed under Hotkeys.
- Rank mode works with only the mouse and with only the keyboard. Q, W and E go 5 seconds back, play or pause, and go 5 seconds forward in the left video, A, S and D do the same for the right one. Tab stays on the rank screen. Clips on the Order tab can now be selected with the keyboard too.
- Every clip gets its place as soon as it is known, so you can stop at any time and go on later. The order is best first.
- With star ratings, rank mode only compares a clip with clips around the same rating, which saves a lot of questions. Clips without stars are compared with everything. The switch Use star ratings on the rank screen turns this off.

## 0.8.0

### Added
- Every project has a status: Working or Published. The button next to the tabs opens a panel with the status, a link to the video (for example your YouTube link, with a Watch button) and notes. A published project shows a Published badge on the projects page, and the published projects are listed below the ones you are working on.
- Mark as published asks which clips ended up in the video. It starts with the clips that are in the video (the ticked ones on the Order tab), and you can add the link right there. The clips you did not use move to a new project by default (named like "Oktober part 2", with the same order), or you can keep them in the project or take them out of it. You can move a project back to Working at any time.
- A Watch video button on the card of a published project, and in the Projects section of the player. It opens the link in your browser (only web links are opened).
- A new filter in the sidebar, Projects: All, In a project, or Not in one. Not in one shows the clips that are still free for a next video. It is saved in presets too.
- The tooltip on the Used status now says where a clip is: "Published in: ..." and "Working on: ...".

## 0.7.0

### Added
- Projects. The Projects button in the top bar now opens a page where you make projects for your videos. Each project shows a few thumbnails, how many clips it has and how long they are together. You can open, rename, duplicate and delete a project there.
- Select clips and choose Add to project in the bar at the bottom. You can pick a project or type a new name. A clip can be in more than one project, and every add has an Undo.
- Open a project to see only its clips. Sorting, grouping and search work like in the library. Remove from project takes selected clips out again (the clips themselves stay in your library). Esc goes back to the projects page.
- Make a project the active project (the pin button), then press P to add the open clip, or the selected clips, to it. You can change the key under Hotkeys.
- The back and forward buttons of your mouse (and Alt+Left and Alt+Right) now walk back and forward through the places you have been: the library, the projects page, a project and the player. You can change the keys under Hotkeys.
- The player has a Projects section. It shows the projects the clip is in (click one to open it, and Back brings you to the clip again), a cross to take the clip out, and Add to a project.
- On the projects page the Projects button turns into Home, and the Random clip button is hidden there.
- The active project comes first on the projects page and in the Add to project lists.
- A clip that is in a project now gets the Used status. Hover over the status on a card to see which projects it is in. In the player the switch (now called "In a project or video") goes on by itself when you add the clip to a project, and cannot be switched off while it is in one. It goes off again when the clip leaves its last project. You can still switch it on yourself for a clip you used before Clip Shelf.
- Every project has two tabs: Clips (as before) and Order. On the Order tab, the clips that have no place yet are on the left (sorted with the sort menu, and the search box works), and the order of your video is on the right. Each row shows the tags, the start of the note, the rating, the length and where the clip starts in the video.
- Give clips a place by dragging them into the list, or select them and press Enter (or Place at end), or type a number and press Place at #. Dragging works like with tags: the clip follows your pointer and the rows slide aside to make room (the list scrolls when you drag near its edge, and Esc cancels the drag). Every row also has up and down arrows, and Alt+Up and Alt+Down work too. The cross takes a clip out of the order again, and Reverse turns the whole order around (with Undo). The rows slide to their new place when you use the arrows or Reverse.
- Drag order to your editor drags the clips of the order, first to last. When you drag selected clips out of a project, the clips that have a place go first, in the order of the project. On the Clips tab a clip that has a place shows its number.
- Clips you add to a project later start on the left, without a place. A clip that is not in your library right now (for example an offline drive) keeps its place in the order.
- Moving a clip to the recycle bin now also takes it out of all its projects, so the numbers stay right. For a clip that is missing from a project already, the projects page and the project header have a Remove button, and the cross on a missing row in the Order tab removes it too. The numbers on the two tabs only count the clips that are there.
- Choose which clips go in the video. Every row of the Order tab has a round tick (Shift+click does a range, Space works on a focused row). Above the list you see "10 of 42 in the video" with its length, and the buttons All, None and Pick first (with a number). Clips that are left out are dimmed and have no start time, and the start times and total length only count the clips that are in the video. The choice is kept per project, and a clip you add later is in the video by default.
- Drag order to your editor now drags only the clips that are in the video and not in the editor yet, so you can add one more clip later (the button then says "Drag 1 new clip"). Every row also has its own drag button for a single clip, which puts that clip in the video as well. Clips you dragged show "In editor". Unticking such a clip (because you took it out of the editor) takes away that mark, and every change has an Undo.
- Tags on a clip card and on a row of the Order tab now fill the whole width of the row. Only the tags that do not fit are counted in a "+N" pill, and when you hover over it a tooltip lists those tags under each other.
- Coming back from the player to the Order tab brings both lists back to where they were, and scrolls to the clip you watched when it is out of view.

## 0.6.0

### Added
- Ctrl+, opens Settings, and closes it again. You can change the key under Hotkeys.
- Group by now works for more than the date. The groups follow the first rule of the sort menu. With Rating first you get a group per rating (5 stars down to Unrated), with Length and Size groups of similar clips (for example "10 to 20 s" or "50 to 100 MB"), and with Name one group per first letter. The Group by buttons change to "Rating" and "No groups" (and so on). Random order has no groups.
- A new switch in Settings, Tags: "Tags you filter on first". When it is on, the tags you are showing or hiding stay at the top of the tag list in the sidebar.

### Changed
- The Group by buttons are no longer greyed out when you sort on Rating, Length, Size or Name.
- Clicking a tag in Settings, Tags shrinks it a little less.

## 0.5.0

### Added
- Presets. A preset is a set of filters (status, tags and rating, and if you want also the date, the folders and the sort order) that you can switch to with one click. The new Preset list in the sidebar has All clips on top, then New preset… and a search field, and then your presets, each with the number of clips it shows and its first filters.
- "New preset…" (also "Save as preset…" while your filters are Custom) makes a preset from the filters as they are now, including changes you have not saved. The preset you came from stays as it was saved, like a new branch in git.
- When you change the filters of a preset, a bar under the list asks what to do: Save changes to the preset, Revert to how it was saved, or Ignore to keep the filters but stop following the preset (they become Custom).
- Switching to another preset while you have unsaved changes does not ask anything. A message with Undo brings your previous filters back.
- Every preset gets the first free key from Alt+1 to Alt+9, and then Alt+0. In Settings, the new Presets tab lets you rename, reorder and delete presets, change or remove their keys, and add the default presets again. The key for All clips can be set under Hotkeys.
- Two presets to start with: Unwatched (only new clips) and To tag (new and watched clips). You can delete them.
- A sort menu in the library. Instead of one Newest/Oldest button you can now sort on Date, Rating, Length, Size, Name or Random, as many rules as there are fields. The top rule counts most, the next ones decide when clips are equal (for example highest rated first, and newest first among clips with the same rating). Change a direction with one click, remove a rule with the X, and change the priority by dragging the handle or with Alt and the up or down arrow key.
- Random sorting keeps the same order until you press "Shuffle again", so clips do not jump around while you work. Random is always the last rule.
- Tooltips in the whole app now have their own look, instead of the plain system ones. They show up after a short moment, also when you reach a button with the keyboard, and they stay out of the way of the window edges.
- Every clip card now shows its file size next to its name. When you sort on name or size, that part lights up so you can see what the order is based on.

- On a preset in Settings, Presets you can now switch on Date, Folders and Sort order after the preset has been made. Switching one on keeps it as the library shows it right now, switching it off forgets it.
- When you merge a tag into another one, a question asks whether the presets that used the old tag get the new tag. Tick "Do this every time" to stop being asked, or choose it under Settings, Presets, "When tags are merged".

### Changed
- The default order is now newest first. Press Reset in the sort menu to switch back to it if you had set something else.
- The Group by buttons are as tall as the buttons next to them.
- The sort menu has its own dropdown lists in the style of the app, with arrow key, Enter and Esc support, instead of the plain system ones. Other dropdowns are dark for now.
- Group by (Day, Week, Month) only works when Date is the first sort rule. Otherwise it is greyed out, with a hint saying why. Your choice is kept for when you sort by date again.
- Unrated clips count as the lowest rating when sorting.
- Your old Newest/Oldest choice is carried over to the new sort menu.
- "Merge into" in Settings, Tags is a dropdown in the style of the app. Long lists scroll, and typing a few letters jumps to a tag. This goes for every dropdown of the app.
- Deleting a tag now also takes it out of the presets that used it.

### Removed
- The switch "Hide watched & tagged clips" in the sidebar. The To tag preset does the same.
- The "Sort mode" button in the top bar, which did not do anything yet.

## 0.4.0

### Added
- Settings now opens as a window on top of the library. Close it with the X, by clicking outside it, or with Esc. Prefer the old full page? Choose "Full page" under General.
- A new General tab, the first one in Settings, with the settings for how Settings itself works and for animations.
- Option to remember the last tab you used in Settings (on by default). Turn it off to always start on General.
- Animations can follow your system setting, be always on, or be off. You can also make them slower or faster.
- Buttons get a little smaller while you hold them down and spring back when you let go. The stars give a small pop. This follows the Animations setting, so it is gone when animations are off.
- The tabs in Settings light up when you hover over them.
- The window buttons in the top right get darker together with the rest of the window when Settings or a dialog is open.
- Tags on a clip can be put in another order. In the player, drag a tag to a new place (the others slide aside, Esc cancels), or focus it with Tab and press Alt and the left or right arrow key. Undo works on it, and it does not change the status of the clip.
- A small + shows up when you hover between two tags in the player. Click it and the next tag you add goes in at that place instead of at the end. Keep adding and they follow each other in order.

### Changed
- Removed the second "Random clip from these results" button above the clips. The Random clip button in the top bar (and the R key) already picks from the current results.
- The stars in the player and in the selection bar no longer fill in while you hover over them, so they behave like the stars in the sidebar.

### Fixed
- Pressing a button in a pill-shaped group (like A-Z, Most clips, Recent) no longer shows a darker edge around the button.

## 0.3.0

### Added
- A calendar for the date filter, in the style of the app. Click the date in the sidebar to open it. Weeks start on Monday, you can jump to a month or a year by clicking the title, and Today, Latest (the day of your newest clip) and Clear are at the bottom.
- Under each day in the calendar, small dots in the colors of New, Watched, Tagged and Used show what is on that day. The dots follow your other filters, so with only "New" on you see where unsorted clips are. Hover a day for the numbers.
- A new Day option in the date filter, with arrows to step to the previous and next day.
- Range: click a first and a last day in the calendar, or use Last 7 days, Last 30 days and This year.
- A "Group by" label in front of the Day, Week and Month buttons above the clips, so they are not mixed up with the date filter.
- Rating filter with a range: choose the lowest and the highest number of stars. Unrated clips have their own checkbox, "Show unrated clips" (on by default). The active filter shows what it does, for example "4 to 5 stars + unrated".
- Hide clips by tag: click a tag in the sidebar once to show only clips with it, twice to hide clips with it (red), three times to clear it. A hidden tag always wins over a shown one. The small ? next to "Tags" explains it.
- A sentence under the tags says what the filter does, for example "Showing clips tagged Air dribble OR Sidewall". The old Any/All switch is now "Match any tag (OR)" and "Match all tags (AND)" and only shows up when two or more tags are shown.
- The library opens with the filters you left it with: status, tags (and any/all), minimum rating, date (including the chosen week or month) and folders. Search text is not remembered. "Reset all" next to the active filters clears everything.
- Sort your tags A-Z, by most clips or by most recently used, in the sidebar and in Settings, Tags. The choice is remembered. "Recent" starts filling in as you tag new clips.

## 0.2.0

### Added
- An About tab in Settings with the version, these release notes, a link to GitHub issues, "Copy diagnostics" for bug reports and a button that opens the logs folder.
- Warnings and errors are written to a log file (`logs` folder in the app data folder), so a problem can be traced afterwards.
- After an update, a small notice links to the release notes.
- Previous and next clip buttons on the sides of the video, which only show when the mouse is close to that side (they replace the two arrows in the header). The arrow turns the accent colour on hover.
- Clicking the video pauses it, with a pause icon in the middle that fades out when you continue.
- Video info and the frame counter only show while the mouse moves over the video, so they no longer cover things like the game chat. The frame counter also shows briefly after stepping a frame with the keyboard.
- Keyboard hint on the Random button in the player. A new setting under Playback & editor turns every keyboard hint off.
- The window remembers its size, position and maximized state.

### Changed
- Muted audio tracks have a red mute button, so you can see at a glance which tracks are off.
- In the tag field, the "Enter" hint now sits on the option that Enter will pick, and moves with the arrow keys.
- Going back to the library scrolls to the clip you just watched, instead of the top.

### Fixed
- The "Numbers" button in Settings, Audio track labels, was squeezed against the edge.

## 0.1.6
- Update check starts 2 seconds after launch instead of 8, and the update notice no longer gets lost if it arrives before the window is ready.

## 0.1.5
- Tag suggestions: choose which tags are suggested after a tag is added, and manage tags (rename, merge, delete) in Settings, Tags.

## 0.1.4
- Integrated title bar, search bar aligned with the clip area, new app icon.

## 0.1.3 and earlier
- Track names from OBS files, per-folder track volume and mute, master mute, automatic "watched", update notices, auto-updater, first releases.
