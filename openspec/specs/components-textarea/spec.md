---
id: components.textarea
kind: intent
statement: "WHILE a textarea holds focus THE textarea SHALL translate key, pointer and clipboard events into effects that edit its text, cursor and selection."
---

# components.textarea

## Purpose

Port of `textarea`, `textarea-view`, `textarea-light`, `selectable-text` and the cursor effects in `basic_components.cljc`. Two details are easy to miss. **Focus is a path:** the contextual `focus` value equals the textarea's `$text` path when it is focused, and `::request-focus` sets it, which is why two textareas never both hold focus. **Editing state is split:** `text` and `focus` live in the app state, while `cursor`, `select-cursor`, `down-pos`, `mpos` and `last-click` live in a `textarea-state` extra map. Effects use multi-path `update` with `collect-one`, so text, cursor and selection change atomically. A few behaviours are faithful quirks of the original and are specified as such, for example previous-line lands on the newline character itself.

## Constraints

| id | kind | expr | traces_to | observes |
|----|------|------|-----------|----------|
| focus_by_path | invariant | a textarea is focused exactly when context focus deep-equals its text path, and request-focus sets focus to that path | [[components.textarea]] | app.toplevel.focus_effect (cross-file) |
| request_focus_on_hit | invariant | a pointer down inside the textarea that yields intents returns request-focus followed by those intents, and a pointer down that yields none returns nothing | [[components.textarea]] |  |
| keys_need_focus | invariant | an unfocused textarea returns no effects for key-press or clipboard events | [[components.textarea]] |  |
| key_map | invariant | in the membrane profile up, down, left, right, enter and backspace map to previous-line, next-line, backward-char, forward-char, insert-newline and delete-backward, any string inserts text, and any other key is ignored | [[components.textarea]] |  |
| insert_splice | invariant | inserting s with cursor c and no selection yields text[0..c] + s + text[c..] with cursor c + len(s), and a nil text yields s | [[components.textarea]] |  |
| insert_replaces_selection | invariant | with a select cursor the range from min(c, sc) to max(c, sc), clamped to len(text), is replaced by s, the cursor becomes min(c, sc) + len(s), and the selection is cleared | [[components.textarea]] |  |
| delete_backward_rule | invariant | with no selection it removes the character before the cursor, where the cursor is first clamped to len(text) and a cursor at 0 removes nothing and with a selection it removes the selected range, and the cursor becomes max(0, min(sc, c) or c - 1) and the selection is cleared | [[components.textarea]] |  |
| cursor_clamped | invariant | after any effect 0 <= cursor <= len(text), forward-char gives min(len, c + 1) and backward-char gives max(0, min(len, c) - 1), and both clear the selection | [[components.textarea]] |  |
| previous_line_quirk | advisory | in the membrane profile previous-line clears the selection and sets the cursor to the index of the last newline at or before c - 1, or to 0 when there is none, which is the newline character itself and not the line start; the extended profile replaces it with the goal-column move | [[components.textarea]] |  |
| next_line_rule | advisory | in the membrane profile next-line clears the selection and sets the cursor to one past the next newline at or after c, or to len(text) when there is none; the extended profile replaces it with the goal-column move | [[components.textarea]] |  |
| pointer_down_cursor | invariant | a pointer down moves the cursor to indexForPosition(font, text, x, y), stores mpos and down-pos as the position, and clears the selection | [[components.textarea]] |  |
| drag_tracks | invariant | a pointer move while down-pos is set stores mpos, and with no down-pos it returns nothing | [[components.textarea]] |  |
| finish_drag_rule | invariant | on pointer up the end index is indexForPosition at the position, the selection start is the index at down-pos when it differs from the end index, plus one when it lies after the end index, and down-pos is cleared | [[components.textarea]] |  |
| double_click_word | invariant | a second click within 500 ms and with squared distance under 100 from the last click selects from the whitespace-bounded word start to the next whitespace or the end of text, and every click records the time and position | [[components.textarea]] |  |
| clipboard_copy_rule | invariant | copy with focus and a selection returns the clipboard-copy effect with text[min..max] and otherwise returns nothing | [[components.textarea]] |  |
| clipboard_cut_rule | invariant | cut with focus and a selection sets the cursor to the range start, clears the selection, sets the text without the range, and returns clipboard-cut with the range and a new-text notification | [[components.textarea]] |  |
| clipboard_paste_rule | invariant | paste with focus returns insert-text with the pasted string | [[components.textarea]] |  |
| text_state_split | invariant | text and focus are edited in app state while cursor, select-cursor, down-pos, mpos and last-click are edited in the textarea-state extra map | [[components.textarea]] |  |
| border_default | invariant | the bordered variant is the default, with padding 5 on x and 2 on y and a 0.65 gray stroke, and the light variant has no border and a 0.97 gray fill | [[components.textarea]] |  |
| selection_drawn | invariant | a selection draws a highlight over its range, and a focused textarea draws a translucent gray cursor | [[components.textarea]] |  |
| enter_event_bubbles | invariant | the enter key effect is a normal effect so a wrapping handler can replace it, as todo-app does | [[components.textarea]] |  |
| ime_compose | advisory | composition input from a mobile keyboard is applied as one insert-text at the end of composition | [[components.textarea]] |  |
| extended_profile | invariant | the textarea has an opt-in profile prop: "membrane" is the default and keeps every baseline behavior, and "extended" routes the editing effects through the editor buffer, so the acceptance baseline stays intact | [[components.textarea]] |  |
| effect_map | invariant | the component exports textareaEffects(options), an installable effect map registering the editing intents: each applier expands its intent into the builtin update that re-applies the interpreter's result against the whole state, so an app installs it beside its own maps and the registered types stay known to the strict profile; the raw set and update writes stay builtins and request-focus and the clipboard effects stay the mount's and the dispatcher's | [[components.textarea]] |  |
| effect_map_profiles | invariant | the map applies the intents under the declared editing profile: membrane keeps the baseline ops with no undo history, extended routes them through the editor buffer recording undo history, and the buffer-only operations route through the buffer under both profiles | [[components.textarea]] |  |
| effect_map_paths | invariant | one installed map serves every textarea of an app: each intent edits only the node its carried text and extra paths address, and sequential editing intents in one batch compose in order | [[components.textarea]] |  |
| extended_key_map | invariant | under the extended profile up and down move by goal column, shift extends the selection of any move, home and end move to line start and end, and ctrl or meta with left, right, home or end moves by word or to document start and end | [[components.textarea]] |  |
| extended_shortcuts | invariant | under the extended profile ctrl or meta with a selects all, with z undoes, and with shift and z or with y redoes, each as a data intent against the textarea state, and the named key delete deletes forward and is never inserted as text | [[components.textarea]] |  |
| extended_state_placement | invariant | the extended profile's own state (the goal x and the undo history) lives in the textarea-state extra map, and one edit writes the text, the cursor, the selection, the goal x and the history in a single atomic pass | [[components.textarea]] |  |
| extended_pointer_placement | invariant | under the extended profile a pointer down resolves its index through the editor buffer's multi-line hit-test and sets the goal x from the resolved position | [[components.textarea]] |  |

## Model

### States

- `unfocused`
- `focused`
- `selecting`
- `selected`

### Transitions

| id | from | to | guard |
|----|------|----|-------|
| t_focus | unfocused | focused | [[components.textarea.request_focus_on_hit]] |
| t_drag_start | focused | selecting | [[components.textarea.pointer_down_cursor]] |
| t_drag_end | selecting | selected | [[components.textarea.finish_drag_rule]] |
| t_edit_selected | selected | focused | [[components.textarea.insert_replaces_selection]] |
| t_move | selected | focused | [[components.textarea.cursor_clamped]] |
| t_blur | focused | unfocused | app.toplevel.click_away_blurs (cross-file) |
| t_blur_selected | selected | unfocused | app.toplevel.click_away_blurs (cross-file) |

## Properties

| id | kind | derives_from | generator | predicate |
|----|------|--------------|-----------|-----------|
| p_focus_path | unit | [[components.textarea.focus_by_path]] | two textareas with different text paths | requesting focus on one leaves the other unfocused |
| p_effect_map | unit | [[components.textarea.effect_map]] | text hello cursor 2, insert XY, backward-char, and a strict app with and without the map installed | the map applies the interpreter's writes at the carried paths, the app without the map throws, and the app with the map still throws on an unknown type |
| p_effect_map_profiles | unit | [[components.textarea.effect_map_profiles]] | the same insert and a buffer-only move under both profiles | extended records undo history for the insert while membrane keeps the baseline without it, and the buffer-only operation applies under both profiles |
| p_effect_map_paths | unit | [[components.textarea.effect_map_paths]] | two textareas under distinct text and extra paths, one batch carrying an insert for one and a delete-backward for the other | each intent edits only the node its carried paths address and the batch composes in order |
| p_request_focus | unit | [[components.textarea.request_focus_on_hit]] | click inside and on empty space | inside returns request-focus first, empty returns nothing |
| p_keys_focus | unit | [[components.textarea.keys_need_focus]] | key events while unfocused | no effects |
| p_key_map | unit | [[components.textarea.key_map]] | each named key and the string s | each yields its effect and others yield none |
| p_insert | unit | [[components.textarea.insert_splice]] | text hello cursor 2 s XY and nil text | hello becomes heXYllo cursor 4, and nil gives XY |
| p_insert_sel | unit | [[components.textarea.insert_replaces_selection]] | text hello cursor 4 select-cursor 1 s Z | text becomes hZo cursor 2 selection nil |
| p_delete | unit | [[components.textarea.delete_backward_rule]] | cursor 0, cursor 3 and a selection | no change at 0, one char removed at 3, range removed with a selection |
| p_cursor | unit | [[components.textarea.cursor_clamped]] | random moves | 0 <= cursor <= len(text) |
| p_prev_line | unit | [[components.textarea.previous_line_quirk]] | text ab newline cd with cursor 4 | cursor becomes 2 and the selection is cleared |
| p_next_line | unit | [[components.textarea.next_line_rule]] | the same text with cursor 0 and cursor 4 | cursor becomes 3 then 5 |
| p_down_cursor | unit | [[components.textarea.pointer_down_cursor]] | click at a known glyph | cursor, mpos and down-pos are set and selection is nil |
| p_drag | unit | [[components.textarea.drag_tracks]] | move with and without down-pos | mpos is set only with down-pos |
| p_finish_drag | unit | [[components.textarea.finish_drag_rule]] | drag from index 1 to index 4 | selection and cursor follow the rule and down-pos is nil |
| p_double_click | unit | [[components.textarea.double_click_word]] | two clicks 200 ms apart then 600 ms apart | the first pair selects a word and the second does not |
| p_copy | unit | [[components.textarea.clipboard_copy_rule]] | selected and unselected | text range or nothing |
| p_cut | unit | [[components.textarea.clipboard_cut_rule]] | selection 1 to 3 in hello | text becomes hlo and the clipboard gets el |
| p_paste | unit | [[components.textarea.clipboard_paste_rule]] | paste focused and unfocused | insert-text or nothing |
| p_state_split | unit | [[components.textarea.text_state_split]] | editing and moving | text paths point into app state and cursor paths into extra |
| p_border | unit | [[components.textarea.border_default]] | both variants | bordered view is larger by 10 by 4 than its body and light has no stroke |
| p_selection_drawn | unit | [[components.textarea.selection_drawn]] | selection present and focused | highlight and cursor nodes exist |
| p_enter | unit | [[components.textarea.enter_event_bubbles]] | enter while focused | the insert-newline effect is returned so it can be replaced |
| p_ime | unit | [[components.textarea.ime_compose]] | composition events | one insert-text at the end |
| p_profile_default | unit | [[components.textarea.extended_profile]] | a textarea rendered without a profile prop and one rendered with the extended profile | the default keeps the membrane previous-line behavior and the extended profile returns intents for the same events |
| p_extended_keys | unit | [[components.textarea.extended_key_map]] | an extended focused textarea receiving up, down, shift+right, end, ctrl+right and ctrl+home | the goal column is preserved, the selection extends, end moves within the line and the ctrl moves go by word and to the document start |
| p_extended_shortcuts | unit | [[components.textarea.extended_shortcuts]] | typed text with ctrl+z, meta+a and ctrl+right, and the named key delete | the typed text is undone, the text is selected, the cursor moves by word and the delete removes the character after the cursor |
| p_extended_state | unit | [[components.textarea.extended_state_placement]] | an extended textarea before and after one edit | the extra map carries the goal x and the history and one edit writes both in the same pass |
| p_extended_pointer | unit | [[components.textarea.extended_pointer_placement]] | a pointer down on the second row of two-line text | the cursor resolves within the second line |

## Requirements

### Requirement: Property coverage mirror

Every property row SHALL be verified by exactly one dedicated scenario;
`ah sync` derives one contract per VERIFIES link.

#### Scenario: p_focus_path

- **WHEN** two textareas with different text paths
- **THEN** requesting focus on one leaves the other unfocused
- **VERIFIES** [[components.textarea.p_focus_path]]

#### Scenario: p_request_focus

- **WHEN** click inside and on empty space
- **THEN** inside returns request-focus first, empty returns nothing
- **VERIFIES** [[components.textarea.p_request_focus]]

#### Scenario: p_keys_focus

- **WHEN** key events while unfocused
- **THEN** no effects
- **VERIFIES** [[components.textarea.p_keys_focus]]

#### Scenario: p_key_map

- **WHEN** each named key and the string s
- **THEN** each yields its effect and others yield none
- **VERIFIES** [[components.textarea.p_key_map]]

#### Scenario: p_insert

- **WHEN** text hello cursor 2 s XY and nil text
- **THEN** hello becomes heXYllo cursor 4, and nil gives XY
- **VERIFIES** [[components.textarea.p_insert]]

#### Scenario: p_insert_sel

- **WHEN** text hello cursor 4 select-cursor 1 s Z
- **THEN** text becomes hZo cursor 2 selection nil
- **VERIFIES** [[components.textarea.p_insert_sel]]

#### Scenario: p_delete

- **WHEN** cursor 0, cursor 3 and a selection
- **THEN** no change at 0, one char removed at 3, range removed with a selection
- **VERIFIES** [[components.textarea.p_delete]]

#### Scenario: p_cursor

- **WHEN** random moves
- **THEN** 0 <= cursor <= len(text)
- **VERIFIES** [[components.textarea.p_cursor]]

#### Scenario: p_prev_line

- **WHEN** text ab newline cd with cursor 4
- **THEN** cursor becomes 2 and the selection is cleared
- **VERIFIES** [[components.textarea.p_prev_line]]

#### Scenario: p_next_line

- **WHEN** the same text with cursor 0 and cursor 4
- **THEN** cursor becomes 3 then 5
- **VERIFIES** [[components.textarea.p_next_line]]

#### Scenario: p_down_cursor

- **WHEN** click at a known glyph
- **THEN** cursor, mpos and down-pos are set and selection is nil
- **VERIFIES** [[components.textarea.p_down_cursor]]

#### Scenario: p_drag

- **WHEN** move with and without down-pos
- **THEN** mpos is set only with down-pos
- **VERIFIES** [[components.textarea.p_drag]]

#### Scenario: p_finish_drag

- **WHEN** drag from index 1 to index 4
- **THEN** selection and cursor follow the rule and down-pos is nil
- **VERIFIES** [[components.textarea.p_finish_drag]]

#### Scenario: p_double_click

- **WHEN** two clicks 200 ms apart then 600 ms apart
- **THEN** the first pair selects a word and the second does not
- **VERIFIES** [[components.textarea.p_double_click]]

#### Scenario: p_copy

- **WHEN** selected and unselected
- **THEN** text range or nothing
- **VERIFIES** [[components.textarea.p_copy]]

#### Scenario: p_cut

- **WHEN** selection 1 to 3 in hello
- **THEN** text becomes hlo and the clipboard gets el
- **VERIFIES** [[components.textarea.p_cut]]

#### Scenario: p_paste

- **WHEN** paste focused and unfocused
- **THEN** insert-text or nothing
- **VERIFIES** [[components.textarea.p_paste]]

#### Scenario: p_state_split

- **WHEN** editing and moving
- **THEN** text paths point into app state and cursor paths into extra
- **VERIFIES** [[components.textarea.p_state_split]]

#### Scenario: p_border

- **WHEN** both variants
- **THEN** bordered view is larger by 10 by 4 than its body and light has no stroke
- **VERIFIES** [[components.textarea.p_border]]

#### Scenario: p_selection_drawn

- **WHEN** selection present and focused
- **THEN** highlight and cursor nodes exist
- **VERIFIES** [[components.textarea.p_selection_drawn]]

#### Scenario: p_enter

- **WHEN** enter while focused
- **THEN** the insert-newline effect is returned so it can be replaced
- **VERIFIES** [[components.textarea.p_enter]]

#### Scenario: p_ime

- **WHEN** composition events
- **THEN** one insert-text at the end
- **VERIFIES** [[components.textarea.p_ime]]

#### Scenario: p_effect_map

- **WHEN** an app with the map installed dispatches insert-text and backward-char, a strict app without the map dispatches the same effects, and a strict app with the map dispatches an unknown type
- **THEN** the map applies the interpreter's writes at the carried paths, the app without the map throws, and the app with the map still throws on the unknown type
- **VERIFIES** [[components.textarea.effect_map]]

#### Scenario: p_effect_map_profiles

- **WHEN** the same insert and a buffer-only move dispatch under both profiles
- **THEN** extended records undo history for the insert while membrane keeps the baseline without it, and the buffer-only operation applies under both profiles
- **VERIFIES** [[components.textarea.effect_map_profiles]]

#### Scenario: p_effect_map_paths

- **WHEN** one app carries two textareas under distinct text and extra paths and one batch carries an insert for one and a delete-backward for the other
- **THEN** each intent edits only the node its carried paths address and the batch composes in order
- **VERIFIES** [[components.textarea.effect_map_paths]]

#### Scenario: p_profile_default

- **WHEN** a textarea rendered without a profile prop and one rendered
  with the extended profile
- **THEN** the default keeps the membrane previous-line behavior and the
  extended profile returns intents for the same events
- **VERIFIES** [[components.textarea.p_profile_default]]

#### Scenario: p_extended_keys

- **WHEN** an extended focused textarea receiving up, down, shift+right,
  end, ctrl+right and ctrl+home
- **THEN** the goal column is preserved, the selection extends, end moves
  within the line and the ctrl moves go by word and to the document start
- **VERIFIES** [[components.textarea.p_extended_keys]]

#### Scenario: p_extended_shortcuts

- **WHEN** typed text with ctrl+z, meta+a and ctrl+right, and the named
  key delete
- **THEN** the typed text is undone, the text is selected, the cursor
  moves by word and the delete removes the character after the cursor
- **VERIFIES** [[components.textarea.p_extended_shortcuts]]

#### Scenario: p_extended_state

- **WHEN** an extended textarea before and after one edit
- **THEN** the extra map carries the goal x and the history and one edit
  writes both in the same pass
- **VERIFIES** [[components.textarea.p_extended_state]]

#### Scenario: p_extended_pointer

- **WHEN** a pointer down on the second row of two-line text
- **THEN** the cursor resolves within the second line
- **VERIFIES** [[components.textarea.p_extended_pointer]]

