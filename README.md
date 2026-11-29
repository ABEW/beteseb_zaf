# Family Flowchart

A browser-based tool for building and arranging a family tree. The app runs in the browser and saves the current tree locally so it is available the next time you open it in the same browser profile.

## Getting started

Open the published site in a modern browser. To run it locally, start a static web server in this folder:

```sh
python3 -m http.server 8000
```

Then visit <http://localhost:8000>.

## Using the tool

- Select **Edit** to add, edit, or remove people and relationships. You can add a parent to the root person, spouses (current or ex), and children.
- When not in edit mode, drag a person horizontally to arrange the chart. Use the pan and zoom controls, or hold Space while dragging to pan.
- Use **Export JSON** to save a backup you can import later with **Import JSON**. **Export PNG** saves an image of the chart.
- **Reset Default** replaces the current chart with the starter tree and saves it in this browser.
- **Clear Local Data** removes the saved tree from this browser and restores the starter tree for the current view.

## Privacy and data

- The family tree is saved in this browser's `localStorage`, under the current browser profile. It is not encrypted. Anyone with access to that profile (including through browser developer tools) may be able to read it.
- The app does not upload the tree or use analytics. The hosting provider still receives ordinary requests for the site and may log request metadata such as IP address and requested files.
- JSON and PNG exports are created in the browser and downloaded to your device. Exported files contain family information; keep them somewhere private and delete them when no longer needed.
- Clearing site data in your browser will also remove the saved tree. Use **Export JSON** first if you want to keep a backup.
- On a shared computer, avoid entering sensitive family details. If you use the tool, click **Clear Local Data** before leaving, then close the browser or guest/private session. This removes the saved tree from this browser profile, but does not delete downloaded exports or guarantee secure erasure; remove any exported files separately.
- Avoid entering information you are not comfortable storing on this device. Do not include real names, family details, or exported tree files in public issues or screenshots.

## Ideas and bug reports

Have an idea for a change or found a problem? [Create an issue](https://github.com/ABEW/beteseb_zaf/issues/new) with a description of what you would like to see or what went wrong. Please keep reports general and do not include private family information; GitHub issues may be publicly visible.
