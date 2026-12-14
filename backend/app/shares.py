"""Snapshot building, sanitization, frozen webpage copies, and fork/continue for shared chats."""

from __future__ import annotations

import io
import os
import shutil
import uuid
import zipfile
from pathlib import Path
from typing import Any

from app import db, sitebox, webpage_git
from app.webpage_preview import resolve_preview

# Tools that touch private account data or render interactive owner-only cards.
# These are omitted from shared snapshots so private metadata and dead controls
# never leak to viewers.
PRIVATE_TOOL_NAMES: frozenset[str] = frozenset(
    {
        "save_memory",
        "update_memory",
        "delete_memory",
        "search_memory",
        "list_memories",
        "remember",
        "forget",
        "search_emails",
        "read_email",
        "draft_email",
        "list_events",
        "read_event",
        "create_event",
        "update_event",
        "propose_event_deletion",
        "suggest_actions",
    }
)

# Directories omitted when freezing a webpage workspace into a share snapshot.
# Source files and built preview output (e.g. dist/) are preserved.
_SKIP_DIRS: frozenset[str] = frozenset({"node_modules", ".git"})

# Maximum size of one file returned by the read-only code viewer (matches main.py).
WEBPAGE_FILE_READ_MAX = 1024 * 1024


def shared_sites_dir() -> Path:
    return db.DATA_DIR / "shared_sites"


def shared_site_dir(share_id: str) -> Path:
    return shared_sites_dir() / share_id


def remove_shared_site(share_id: str) -> None:
    """Delete a share's frozen webpage folder, ignoring missing directories."""
    target = shared_site_dir(share_id)
    if target.exists():
        shutil.rmtree(target, ignore_errors=True)


def _is_private_tool(name: str | None) -> bool:
    if not name:
        return False
    lower = name.lower()
    if lower in PRIVATE_TOOL_NAMES:
        return True
    return "memory" in lower or "gmail" in lower or "calendar" in lower


def resolve_active_branch(
    messages: list[dict], active_leaf_uid: str | None = None
) -> list[dict]:
    """Return the active root->leaf chain matching src/lib/branching.js."""
    if not messages:
        return []

    by_id: dict[str, dict] = {}
    for m in messages:
        mid = m.get("id")
        if mid:
            by_id[mid] = m

    # Legacy flat messages without uids
    if not by_id:
        return list(messages)

    if active_leaf_uid and active_leaf_uid in by_id:
        chain: list[dict] = []
        seen: set[str] = set()
        curr: dict | None = by_id.get(active_leaf_uid)
        while curr is not None:
            cid = curr.get("id")
            if cid in seen:
                break
            if cid:
                seen.add(cid)
            chain.append(curr)
            pid = curr.get("parentId")
            curr = by_id.get(pid) if pid else None
        chain.reverse()
        if chain:
            return chain

    # Fallback: newest root -> newest child at each level
    def children_of(parent_id: str | None) -> list[dict]:
        kids = [m for m in messages if (m.get("parentId") or None) == parent_id]
        kids.sort(key=lambda m: m.get("branchIndex") or 0)
        return kids

    roots = children_of(None)
    if not roots:
        return list(messages)
    curr = roots[-1]
    chain = [curr]
    seen = {curr["id"]} if curr.get("id") else set()
    while True:
        kids = children_of(curr.get("id"))
        if not kids:
            break
        nxt = kids[-1]
        nid = nxt.get("id")
        if nid and nid in seen:
            break
        if nid:
            seen.add(nid)
        chain.append(nxt)
        curr = nxt
    return chain


def _sanitize_tool(tool: dict) -> dict | None:
    if not isinstance(tool, dict):
        return None
    name = tool.get("name")
    if _is_private_tool(name):
        return None
    cleaned = {
        "name": name or "",
        "display": tool.get("display", ""),
    }
    if "args" in tool and isinstance(tool["args"], dict):
        cleaned["args"] = tool["args"]
    if "status" in tool:
        cleaned["status"] = tool["status"]
    if "summary" in tool:
        cleaned["summary"] = tool["summary"]
    return cleaned


def _sanitize_message(
    msg: dict,
    image_ids: list[str],
    attachment_ids: list[str],
) -> dict:
    raw_tools = msg.get("tools") or []
    tools: list[dict] = []
    for t in raw_tools:
        ct = _sanitize_tool(t)
        if ct is not None:
            tools.append(ct)

    raw_parts = msg.get("parts") or []
    parts: list[dict] = []
    for p in raw_parts:
        if not isinstance(p, dict):
            continue
        ptype = p.get("type")
        if ptype == "tool":
            if _is_private_tool(p.get("name")):
                continue
            ct = _sanitize_tool(p)
            if ct is not None:
                parts.append({"type": "tool", **ct})
        elif ptype in ("draft", "event_deletion", "memory"):
            continue
        elif ptype == "image":
            img_id = p.get("imageId")
            if img_id and img_id not in image_ids:
                image_ids.append(img_id)
            parts.append(dict(p))
        elif ptype == "attachment":
            att_id = p.get("attachmentId")
            if att_id and att_id not in attachment_ids:
                attachment_ids.append(att_id)
            parts.append(dict(p))
        else:
            parts.append(dict(p))

    return {
        "id": msg.get("id") or uuid.uuid4().hex,
        "parentId": msg.get("parentId"),
        "branchIndex": 0,
        "role": msg.get("role", "assistant"),
        "content": msg.get("content", ""),
        "reasoning": msg.get("reasoning", ""),
        "tools": tools,
        "parts": parts,
        "thinkingDone": bool(msg.get("thinkingDone", True)),
        "thoughtSeconds": msg.get("thoughtSeconds"),
    }


def _resolve_story_snapshot(user_id: str, story: dict | None) -> dict | None:
    if not isinstance(story, dict):
        return None
    out = dict(story)
    # Inline custom characters so viewers never query the author's story_characters table.
    char_ids = [cid for cid in (story.get("characters") or []) if isinstance(cid, int)]
    player_char_id = story.get("playerCharacter")
    wanted_ids = list(char_ids)
    if isinstance(player_char_id, int) and player_char_id not in wanted_ids:
        wanted_ids.append(player_char_id)

    if wanted_ids:
        all_chars = {c["id"]: c for c in db.list_story_characters(user_id)}
        out["resolvedCharacters"] = [
            {
                "name": all_chars[cid]["name"],
                "description": all_chars[cid]["description"],
                "voice": all_chars[cid]["voice"],
            }
            for cid in char_ids
            if cid in all_chars
        ]
        if isinstance(player_char_id, int) and player_char_id in all_chars:
            pc = all_chars[player_char_id]
            out["resolvedPlayerCharacter"] = {
                "name": pc["name"],
                "description": pc["description"],
                "voice": pc["voice"],
            }
    return out


def _active_chapters_for_path(
    chat_id: str, path_uids: set[str]
) -> list[dict]:
    chapters = db.list_story_chapters(chat_id)
    out = []
    for ch in chapters:
        end_uid = ch.get("end_uid")
        if end_uid and path_uids and end_uid not in path_uids:
            continue
        out.append(
            {
                "startUid": ch.get("start_uid"),
                "endUid": end_uid,
                "text": ch.get("text", ""),
            }
        )
    return out


def _copy_site_tree(src: Path, dst: Path) -> int:
    """Copy a webpage workspace into a frozen snapshot dir, skipping node_modules and .git."""
    if dst.exists():
        shutil.rmtree(dst, ignore_errors=True)
    if not src.is_dir():
        return 0
    dst.mkdir(parents=True, exist_ok=True)
    file_count = 0
    for root, dirs, files in os.walk(src):
        dirs[:] = [d for d in dirs if d not in _SKIP_DIRS]
        rel_root = Path(root).relative_to(src)
        target_root = dst / rel_root
        target_root.mkdir(parents=True, exist_ok=True)
        for fname in files:
            src_file = Path(root) / fname
            if src_file.is_symlink() or not src_file.is_file():
                continue
            shutil.copy2(src_file, target_root / fname)
            file_count += 1
    return file_count


def list_shared_webpage_files(share_id: str) -> list[dict]:
    """List files in a share's frozen webpage directory for the read-only Code tab."""
    root = shared_site_dir(share_id)
    if not root.is_dir():
        return []
    entries: list[dict] = []
    for dirpath, dirs, files in os.walk(root):
        dirs[:] = sorted(d for d in dirs if d not in _SKIP_DIRS and d != "dist")
        rel_dir = Path(dirpath).relative_to(root)
        for fname in sorted(files):
            fpath = Path(dirpath) / fname
            if not fpath.is_file():
                continue
            rel = (rel_dir / fname).as_posix()
            entries.append({"path": rel, "size": fpath.stat().st_size})
    # If everything was in dist/ (edge case), include dist/ files too
    if not entries:
        for dirpath, dirs, files in os.walk(root):
            dirs[:] = sorted(d for d in dirs if d not in _SKIP_DIRS)
            rel_dir = Path(dirpath).relative_to(root)
            for fname in sorted(files):
                fpath = Path(dirpath) / fname
                if fpath.is_file():
                    entries.append(
                        {"path": (rel_dir / fname).as_posix(), "size": fpath.stat().st_size}
                    )
    return entries


def read_shared_webpage_file(share_id: str, rel_path: str) -> dict | None:
    """Read one file from a frozen webpage snapshot (path-traversal safe)."""
    root = shared_site_dir(share_id).resolve()
    if not root.is_dir():
        return None
    clean = rel_path.lstrip("/")
    target = (root / clean).resolve()
    if root not in target.parents or not target.is_file():
        return None
    size = target.stat().st_size
    if size > WEBPAGE_FILE_READ_MAX:
        return {"path": clean, "size": size, "binary": True, "content": ""}
    raw = target.read_bytes()
    if b"\x00" in raw[:8192]:
        return {"path": clean, "size": size, "binary": True, "content": ""}
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        return {"path": clean, "size": size, "binary": True, "content": ""}
    return {"path": clean, "size": size, "binary": False, "content": text}


def build_shared_webpage_zip(share_id: str) -> bytes | None:
    """Zip the frozen webpage snapshot for download."""
    root = shared_site_dir(share_id)
    if not root.is_dir():
        return None
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for dirpath, dirs, files in os.walk(root):
            dirs[:] = sorted(d for d in dirs if d not in _SKIP_DIRS)
            rel_dir = Path(dirpath).relative_to(root)
            for fname in sorted(files):
                fpath = Path(dirpath) / fname
                if fpath.is_file():
                    zf.write(fpath, (rel_dir / fname).as_posix())
    return buf.getvalue()


def resolve_shared_webpage_preview(share_id: str, path: str) -> tuple[bytes, str] | None:
    """Resolve one preview file from a share's frozen webpage snapshot."""
    root = shared_site_dir(share_id)
    if not root.is_dir():
        return None
    base = f"/api/v1/shares/{share_id}/webpage/preview"
    return resolve_preview(root, base, path)


def inspect_chat_for_share(user_id: str, chat_id: str) -> dict | None:
    """Collect active-branch metadata used by the Share dialog before/after sharing."""
    chat = db.get_chat(user_id, chat_id)
    if chat is None:
        return None
    all_messages = db.list_messages_by_chat([chat_id]).get(chat_id, [])
    active = resolve_active_branch(all_messages, chat.get("active_leaf_uid"))

    attachment_ids: list[str] = []
    image_ids: list[str] = []
    for m in active:
        for p in m.get("parts") or []:
            if not isinstance(p, dict):
                continue
            if p.get("type") == "attachment" and p.get("attachmentId"):
                if p["attachmentId"] not in attachment_ids:
                    attachment_ids.append(p["attachmentId"])
            elif p.get("type") == "image" and p.get("imageId"):
                if p["imageId"] not in image_ids:
                    image_ids.append(p["imageId"])

    upload_names: list[str] = []
    for aid in attachment_ids:
        row = db.get_attachment(user_id, aid)
        if row is not None:
            upload_names.append(row["filename"])

    site = db.get_webpage_site(user_id, chat_id)
    has_webpage = bool(site and sitebox.workspace_dir(site["id"]).is_dir())

    return {
        "chat": chat,
        "activeMessages": active,
        "messageCount": len(active),
        "uploadCount": len(upload_names),
        "uploadNames": upload_names,
        "hasWebpage": has_webpage,
        "activeLeafUid": active[-1]["id"] if active else None,
    }


def create_or_update_share(
    user: dict,
    chat_id: str,
    title: str | None = None,
) -> dict:
    """Build a fresh point-in-time snapshot and upsert the chat's share row."""
    user_id = user["id"]
    info = inspect_chat_for_share(user_id, chat_id)
    if info is None:
        raise LookupError("Chat not found")

    chat = info["chat"]
    active = info["activeMessages"]
    if not active:
        raise ValueError("Cannot share an empty chat")

    existing = db.get_share_by_chat(user_id, chat_id)
    share_id = existing["id"] if existing else db.new_share_id()

    share_title = (title or "").strip() or (existing["title"] if existing else "") or chat["title"]
    if share_title == "New chat":
        share_title = "Shared chat"

    image_ids: list[str] = []
    attachment_ids: list[str] = []
    sanitized_messages = [
        _sanitize_message(m, image_ids, attachment_ids) for m in active
    ]
    # Re-link linear parentIds cleanly in the snapshot
    for idx, sm in enumerate(sanitized_messages):
        sm["parentId"] = sanitized_messages[idx - 1]["id"] if idx > 0 else None

    attachments_meta: dict[str, dict] = {}
    valid_attachment_ids: list[str] = []
    for aid in attachment_ids:
        row = db.get_attachment(user_id, aid)
        if row is not None:
            valid_attachment_ids.append(aid)
            attachments_meta[aid] = {
                "id": row["id"],
                "kind": row["kind"],
                "filename": row["filename"],
                "mime": row["mime"],
                "size": row["size_bytes"],
                "charCount": row["char_count"],
            }

    valid_image_ids: list[str] = []
    for iid in image_ids:
        if db.get_image(user_id, iid) is not None:
            valid_image_ids.append(iid)

    path_uids = {m["id"] for m in active if m.get("id")}
    story_snapshot = (
        _resolve_story_snapshot(user_id, chat.get("story"))
        if chat.get("mode") == "story"
        else None
    )
    chapters_snapshot = (
        _active_chapters_for_path(chat_id, path_uids)
        if chat.get("mode") == "story"
        else []
    )

    site = db.get_webpage_site(user_id, chat_id)
    webpage_meta: dict[str, Any] | None = None
    has_webpage = False
    if site is not None:
        src_dir = sitebox.workspace_dir(site["id"])
        file_count = _copy_site_tree(src_dir, shared_site_dir(share_id))
        if file_count > 0:
            has_webpage = True
            webpage_meta = {"fileCount": file_count}
        else:
            remove_shared_site(share_id)
    else:
        remove_shared_site(share_id)

    snapshot = {
        "messages": sanitized_messages,
        "story": story_snapshot,
        "chapters": chapters_snapshot,
        "imageIds": valid_image_ids,
        "attachmentIds": valid_attachment_ids,
        "attachments": attachments_meta,
        "webpage": webpage_meta,
    }

    is_adult = bool(user.get("adult_mode", False)) or (
        bool(existing["is_adult"]) if existing else False
    )

    return db.upsert_shared_chat(
        share_id=share_id,
        chat_id=chat_id,
        user_id=user_id,
        title=share_title,
        mode=chat.get("mode") or "chat",
        is_adult=is_adult,
        has_webpage=has_webpage,
        has_uploads=bool(valid_attachment_ids),
        message_count=len(sanitized_messages),
        source_leaf_uid=info["activeLeafUid"],
        source_updated_at=chat["updated_at"],
        snapshot=snapshot,
    )


def continue_shared_chat(share: dict, viewer: dict) -> dict:
    """Clone a shared snapshot into the viewer's own account as a brand-new chat."""
    viewer_id = viewer["id"]
    snapshot = share["snapshot"] or {}
    mode = share.get("mode") or "chat"

    # Build StorySetup compatible dict (drop author-private integer IDs, keep
    # world/scenario/lore cast/player notes, and fold any resolved custom
    # character details into player/scenario notes so the story continues seamlessly).
    story_for_new_chat: dict | None = None
    if mode == "story" and isinstance(snapshot.get("story"), dict):
        raw_story = snapshot["story"]
        story_for_new_chat = {
            "world": raw_story.get("world", "cappuccina"),
            "worldText": raw_story.get("worldText", ""),
            "scenario": raw_story.get("scenario", ""),
            "withCappuccina": raw_story.get("withCappuccina", True),
            "cast": list(raw_story.get("cast") or []),
            "characters": [],
            "player": raw_story.get("player", ""),
            "playerCharacter": None,
        }
        # Preserve resolved custom characters in scenario notes so the model keeps their voices
        resolved_chars = raw_story.get("resolvedCharacters") or []
        if resolved_chars:
            char_lines = [
                f"- {c.get('name', '')}: {c.get('description', '')}".strip(": ")
                for c in resolved_chars
                if c.get("name")
            ]
            if char_lines:
                extra = "\n\nCast:\n" + "\n".join(char_lines)
                story_for_new_chat["scenario"] = (
                    (story_for_new_chat["scenario"] + extra).strip()[:2000]
                )
        resolved_pc = raw_story.get("resolvedPlayerCharacter")
        if isinstance(resolved_pc, dict) and resolved_pc.get("name"):
            pc_note = f"{resolved_pc['name']}: {resolved_pc.get('description', '')}".strip(": ")
            story_for_new_chat["player"] = (
                f"{story_for_new_chat['player']}\n{pc_note}".strip()[:1000]
            )

    new_chat = db.create_chat(
        viewer_id,
        title=share["title"],
        mode=mode,
        story=story_for_new_chat,
    )
    new_chat_id = new_chat["id"]

    # Clone images so the viewer owns independent copies
    image_id_map: dict[str, str] = {}
    for old_img_id in snapshot.get("imageIds") or []:
        old_row = db.get_image_by_id(old_img_id)
        if old_row is None:
            continue
        old_path = db.image_file_path(old_row["id"], old_row["mime"])
        if not old_path.is_file():
            continue
        cloned = db.create_image(
            viewer_id,
            new_chat_id,
            old_path.read_bytes(),
            mime=old_row["mime"],
            width=old_row.get("width"),
            height=old_row.get("height"),
            prompt=old_row.get("prompt", ""),
        )
        image_id_map[old_img_id] = cloned["id"]

    # Clone attachments so the viewer owns independent copies
    att_id_map: dict[str, str] = {}
    for old_att_id in snapshot.get("attachmentIds") or []:
        old_row = db.get_attachment_by_id(old_att_id)
        if old_row is None:
            continue
        old_path = db.attachment_file_path(old_row["id"], old_row["filename"])
        if not old_path.is_file():
            continue
        cloned = db.create_attachment(
            viewer_id,
            new_chat_id,
            filename=old_row["filename"],
            data=old_path.read_bytes(),
            kind=old_row["kind"],
            mime=old_row["mime"],
            text=old_row.get("text", ""),
        )
        att_id_map[old_att_id] = cloned["id"]

    # Clone messages with fresh uids and remapped image/attachment IDs
    uid_map: dict[str, str] = {}
    cloned_messages: list[dict] = []
    prev_uid: str | None = None
    for m in snapshot.get("messages") or []:
        old_uid = m.get("id") or ""
        new_uid = uuid.uuid4().hex
        if old_uid:
            uid_map[old_uid] = new_uid

        new_parts = []
        for p in m.get("parts") or []:
            if not isinstance(p, dict):
                continue
            np = dict(p)
            if np.get("type") == "image" and np.get("imageId") in image_id_map:
                np["imageId"] = image_id_map[np["imageId"]]
            elif np.get("type") == "attachment" and np.get("attachmentId") in att_id_map:
                np["attachmentId"] = att_id_map[np["attachmentId"]]
            new_parts.append(np)

        cloned_messages.append(
            {
                "uid": new_uid,
                "parent_uid": prev_uid,
                "branch_index": 0,
                "role": m.get("role", "assistant"),
                "content": m.get("content", ""),
                "reasoning": m.get("reasoning", ""),
                "tools": m.get("tools") or [],
                "parts": new_parts,
                "thinking_done": bool(m.get("thinkingDone", True)),
                "thought_seconds": m.get("thoughtSeconds"),
            }
        )
        prev_uid = new_uid

    if cloned_messages:
        db.replace_chat_messages(new_chat_id, cloned_messages)
        db.set_chat_active_leaf(viewer_id, new_chat_id, prev_uid)

    # Clone story chapters if present
    if mode == "story":
        for ch in snapshot.get("chapters") or []:
            text = (ch.get("text") or "").strip()
            if not text:
                continue
            db.create_story_chapter(
                new_chat_id,
                text=text,
                start_uid=uid_map.get(ch.get("startUid") or ""),
                end_uid=uid_map.get(ch.get("endUid") or ""),
            )

    # Clone frozen webpage snapshot into a fresh site workspace if present
    if share.get("has_webpage"):
        src_dir = shared_site_dir(share["id"])
        if src_dir.is_dir():
            preview_key = uuid.uuid4().hex
            new_site = db.create_webpage_site(viewer_id, new_chat_id, preview_key)
            dst_dir = sitebox.workspace_dir(new_site["id"])
            if _copy_site_tree(src_dir, dst_dir) > 0:
                try:
                    webpage_git.init_workspace(dst_dir)
                except Exception:
                    pass

    return new_chat
