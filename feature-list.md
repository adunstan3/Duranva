# Duranva: feature list

- **Platform:** Electron desktop app with a React front end and Node backend, works fully offline, Windows installer, and Playwright end-to-end tests.
- **Look:** Canva-style layout, with a dark blue Durandal identity and logo.
- **Branding (from [durandal.us](https://www.durandal.us/)):**
  - Colours: a standard Durandal palette ships with the app, built from Durandal blue `#084A79`. Defined in [durandal-theme.json](branding/durandal-theme.json).
  - Interface fonts: Space Grotesk for headings and Raleway for everything else. Calibri stays the default for text on the canvas.
  - App logo: a "D" with a paintbrush across it, its bristles at the top left, in the app's upper-left corner (blue on light backgrounds, white on dark ones, with lighter blue bristles). The Windows taskbar icon is the same logo on a white rounded tile, [duranva-app-icon.ico](branding/duranva-app-icon.ico). Files are in [branding](branding/).
- **Canvas:** infinite canvas with a light grey dot grid, and named white sections that carry their contents when moved, in any size or as a slide or page.
- **Shapes:** rectangles, ellipses, and polygons or stars with any number of sides from 3 to 100. Fill, background, opacity, borders, double-click to add text, and separate text boxes.
- [x] **Focus on a section:** double-click a section to fill the view with it. Ctrl and the arrow keys go to the next one, and a row of small previews along the bottom goes to any of them.
- **Arrows:** snap to shapes, stay attached, draggable bends, and tidy elbow routing.
- **Organising:** layers and ordering, lock and unlock, named groups, and a layers tree on the left.
- **Editing basics:** undo and redo, copy, paste and duplicate, multi-select, align and distribute, snapping guides, zoom and pan, and keyboard shortcuts.
- **Files:** a single `.drva` file with images embedded, a file picker on launch, switching files, recent files, autosave and crash recovery.
- **Images:** remove the background, and paint back what shouldn't have gone. Import from a file or paste from the clipboard with Ctrl+V. Resize with the aspect ratio locked or free, crop, rotate, flip horizontally or vertically, and set opacity and borders.
- **Colour:** colour picker with saved palettes, including the standard Durandal palette.
- **Fonts:** a standard set of fonts, with Calibri as the default. Calibri can't be bundled, so the app uses the copy installed with Windows and falls back to Carlito, a free font with matching spacing.
- **Rulers:** rulers along the edges of the workspace.
- **Export:** from a selection, a section or an individual slide. PNG is the priority, then PDF, then SVG if time allows.
- **Printing:** send a page or slide straight to a printer through the Windows print dialog.
- [x] **Canva import:** bring existing Canva drawings into Duranva, keeping them as editable as possible.
- [x] **Screen recording:** a button in the top bar that records the app window to a video file, so beta testers can show bugs. It records only Duranva, shows clearly when it's on, and never sends anything by itself.
- [x] **Changing shapes:** turn a shape into another kind, such as a rectangle into a circle, keeping its size, look, words and arrows.
- [x] **Many-sided shapes:** polygons and stars with any number of sides from 3 to 100, such as 13.
- [x] **Tutorial:** opens the first time the app starts and walks through the basics, with each thing to try on a blank drawing. Afterwards it's in the Help menu.
- **Library:** milsymbol military symbols, free icons for cars, planes and soldiers, a large custom antenna set, and terrain icons.
- **Updates:** on launch and every minute after that, checks the releases in the private Duranva repo using a bundled read-only token, with a manual update file as the offline fallback. The app is for internal company use and its source is delivered with it, so a separate releases-only repo isn't needed. The token must be limited to reading this one repo, and is added at build time rather than committed.
- **Future:** sharing, live editing, version history, comments and a website through a server. They work with a local one, and wait for the real one. See the [server plan](server-plan.md).

## Second wave of features

Every idea with an `x` in its box is finished, as of version 0.3.0. The others haven't been approved. To approve one, put an `x` in its box and say so, so that it isn't mistaken for a finished one.

### Radio and mission planning

- [x] ★ **1. Coverage shapes:** antenna beams, range rings and jamming zones with adjustable range, beamwidth and direction.
- [x] ★ **2. Link lines:** arrow styles for radio, radar, wired and jammed links, labelled with details such as frequency or band.
- [x] **3. Map backgrounds:** import a map image and lock it at the back, to draw on top of.
- [x] **5. Automatic legend:** build a key from the symbols used. In a section it shows only what's in that section, and outside of sections the whole drawing. If it lands out of sight, the view pans to it.
- [ ] **6. Frequency chart:** a spectrum bar showing which bands each system uses, with overlaps highlighted.
- [ ] **7. Quick radio calculations:** estimate free-space path loss and radio horizon, and draw the result as a ring or link label.
- [ ] **8. Terrain profile:** sketch a side view between two points to show line of sight.

### Documents and sharing

- [x] ★ **9. Classification banners:** every new drawing starts as Unclassified. The marking is a thin strip at the top and bottom of the canvas, and of every section, export and printout. Lowering a drawing deletes saved versions that are higher, after asking. File names get anything above CUI. Classifications of your own are kept for every drawing, and can be dragged into order.
- [x] ★ **10. Your own library:** save any group as a reusable item, and share packs of items as files.
- [x] **11. Templates and master pages:** reusable backgrounds, logos, titles and page numbers.
- [x] **12. Layer sets:** switch groups of objects on or off, such as "friendly", "threat" and "terrain".
- [x] **13. Version history:** name snapshots and restore them offline.
- [ ] **14. Compare versions:** highlight what changed between two copies of a drawing.
- [x] **15. Comments and sticky notes:** left out of exports by default.
- [ ] **16. Password-protected files:** encrypt sensitive `.drva` files.
- [x] **17. PowerPoint export:** slides with shapes that stay editable.
- [x] **18. Export everything:** save all pages and sections in one go, with sensible file names.
- [x] **19. SVG import:** bring in artwork from other programs as editable shapes.

### Presenting

- [x] ★ **20. Presentation mode:** show slides full screen, or step through sections of the infinite canvas.
- [ ] **21. Step-by-step reveals:** show parts of a diagram in phases while presenting.
- [ ] **22. Links:** click an object to jump to another section or page.

### Faster editing

- [x] **23. Quick connect:** drag from a shape's edge to create a connected copy.
- [x] **24. Copy style:** apply one object's look to others.
- [x] **25. Colour picker from the screen:** take a colour from anything on the canvas.
- [x] **26. Command search:** press Ctrl+K to find any action, object or library item.
- [x] **27. Find and replace:** search text across the whole file.
- [x] **29. Tables:** simple grids for equipment lists and frequency plans.
- [ ] **30. Diagrams from a spreadsheet:** turn a CSV list of systems and links into a first draft.
- [x] **31. Auto-layout:** tidy a messy diagram in one click.
- [x] **32. Freehand pen and highlighter:** quick mark-ups.
- [x] **33. Icon recolouring:** match any library icon to your palette.
- [x] **34. Minimap:** a small view of the whole canvas for getting around large drawings.
- [x] **35. Offline spell check:** with a custom dictionary for acronyms.
- [x] **40. Equations:** typed as LaTeX or built with buttons, and drawn as sharp shapes that can be recoloured, resized and exported.
- [x] **41. Copy between drawings:** copy in one open drawing and paste in another, with pictures, also between tabs of the website and the app. Pasting from a higher classification asks first.
- [x] **42. Find your way in shared drawings:** search by name, folder or person, sort, and open or close folders.
- [x] **43. AI agents:** let an AI program on this computer answer questions about a drawing, draw in it, start new ones, and export sections to a folder. Off until you turn it on in Tools, and closed to anything above UNCLASSIFIED unless you allow it.
- [x] **44. TikZ for LaTeX:** export a drawing as TikZ code to copy, save, or view and edit in colour, and bring TikZ pictures in as shapes from a .tex file or by pasting.
- [x] **45. Joke templates:** 43 well-known kinds of memes, drawn for Duranva, at the very bottom of the library, with words to fill in.
- [x] **46. Update pop-up:** looks for a new version every minute while the app is open, and says so in the top corner.
- [x] **47. File browser:** tabs for Home, what others share with you, local files and what you deleted. One line for each file with its owner, and column headings to sort files and folders by. Click to select and double-click to open, with what you can do in the bar at the top and on the right mouse button. Drag files into folders, folders into folders, and both into an order of your own. A folder shows the highest classification inside it, and anything above CUI has a muted red outline.
- [x] **48. Ask to edit:** trying to change a drawing that's view only says so, with a button to ask. The owners can allow it from the bell on the home screen.
- [x] **49. Several files at once:** select them with Shift or Ctrl, then share, download, duplicate, move, delete or restore all of them together.
- [x] **50. Work templates:** a Gantt chart, flowchart, sequence, class and state diagrams, database tables, a system overview, task board, timeline, work breakdown, risk matrix and who does what. They're above the joke templates in the library, made of shapes with arrows that stay attached.
- [x] **51. Tips:** a short tip on the home screen about something easy to miss, and another one every time it opens.

### App and beta testing

- [x] **36. Dark mode:** a dark interface to suit the Durandal blue.
- [x] **37. Custom shortcuts:** change any keyboard shortcut.
- [x] **38. Offline feedback report:** testers save logs and a description to one file and send it to you.
- [x] **39. Update rollback:** return to the previous version if a beta build breaks.
