"""Tests for unlisted chat sharing: snapshots, sanitization, media/webpage scoping,
forking/continue, Adult mode gating, revocation, and chat/account deletion cascade."""

from fastapi.testclient import TestClient

from app import auth, db, main, shares, sitebox


def _make_user(email: str, name: str, sub: str, adult: bool = False):
    user = db.create_google_user(email, name, sub)
    if adult:
        db.update_user_adult_mode(user["id"], True)
        user = db.get_user_by_id(user["id"])
    token = db.create_session(user["id"])
    return user, token


def _auth_client(token: str) -> TestClient:
    client = TestClient(main.app)
    client.cookies.set(auth.SESSION_COOKIE, token)
    return client


def _seed_chat_with_branch(user_id: str) -> str:
    chat = db.create_chat(user_id, title="Original Title")
    cid = chat["id"]
    # Root user msg -> two assistant branches (b0 and b1), active leaf on b1
    db.replace_chat_messages(
        cid,
        [
            {
                "uid": "u1",
                "parent_uid": None,
                "branch_index": 0,
                "role": "user",
                "content": "Hello Cappuccina",
                "parts": [{"type": "text", "text": "Hello Cappuccina"}],
            },
            {
                "uid": "a1-old",
                "parent_uid": "u1",
                "branch_index": 0,
                "role": "assistant",
                "content": "Old branch secret",
                "parts": [{"type": "text", "text": "Old branch secret"}],
            },
            {
                "uid": "a1-active",
                "parent_uid": "u1",
                "branch_index": 1,
                "role": "assistant",
                "content": "Active branch reply",
                "reasoning": "Thinking step",
                "tools": [
                    {"name": "web_search", "display": "Searched web", "args": {"query": "planets"}},
                    {"name": "save_memory", "display": "Saved memory", "args": {"content": "private fact"}},
                    {"name": "draft_email", "display": "Drafted email", "args": {"to": "boss@example.com"}},
                ],
                "parts": [
                    {"type": "tool", "name": "web_search", "display": "Searched web"},
                    {"type": "tool", "name": "save_memory", "display": "Saved memory"},
                    {"type": "draft", "draft_id": "d1"},
                    {"type": "text", "text": "Active branch reply"},
                ],
                "thinking_done": True,
                "thought_seconds": 2.5,
            },
        ],
    )
    db.set_chat_active_leaf(user_id, cid, "a1-active")
    return cid


def test_share_snapshot_sanitization_and_update(isolated_db):
    user, token = _make_user("alice@example.com", "Alice RealName", "sub-alice")
    cid = _seed_chat_with_branch(user["id"])
    owner = _auth_client(token)
    anon = TestClient(main.app)

    # Create share with custom title
    res = owner.post(f"/api/v1/chats/{cid}/share", json={"title": "Public Study Notes"})
    assert res.status_code == 200
    created = res.json()
    share_id = created["id"]
    assert created["title"] == "Public Study Notes"
    assert created["messageCount"] == 2
    assert created["isAdult"] is False

    # Public viewer can fetch without auth and sees noindex header
    pub = anon.get(f"/api/v1/shares/{share_id}")
    assert pub.status_code == 200
    assert "noindex" in pub.headers.get("x-robots-tag", "").lower()
    data = pub.json()
    assert data["title"] == "Public Study Notes"
    assert "Alice RealName" not in str(data)
    # Only active branch is included (old branch omitted)
    assert [m["content"] for m in data["messages"]] == [
        "Hello Cappuccina",
        "Active branch reply",
    ]
    # Private tools/parts stripped, normal tool kept
    assistant = data["messages"][1]
    assert [t["name"] for t in assistant["tools"]] == ["web_search"]
    assert all(p.get("name") != "save_memory" and p.get("type") != "draft" for p in assistant["parts"])

    # Appending a new message later does NOT mutate the frozen snapshot
    db.append_chat_message(cid, "user", "Later private message", uid="u2", parent_uid="a1-active")
    db.set_chat_active_leaf(user["id"], cid, "u2")

    pub_still_frozen = anon.get(f"/api/v1/shares/{share_id}").json()
    assert len(pub_still_frozen["messages"]) == 2

    status = owner.get(f"/api/v1/chats/{cid}/share").json()
    assert status["hasUpdates"] is True
    assert status["newMessageCount"] == 1

    # Updating the link refreshes the snapshot at the SAME share_id
    updated = owner.post(f"/api/v1/chats/{cid}/share", json={"title": "Public Study Notes"}).json()
    assert updated["id"] == share_id
    assert updated["messageCount"] == 3
    assert len(anon.get(f"/api/v1/shares/{share_id}").json()["messages"]) == 3


def test_revoke_and_reshare_generates_new_id(isolated_db):
    user, token = _make_user("bob@example.com", "Bob", "sub-bob")
    cid = _seed_chat_with_branch(user["id"])
    owner = _auth_client(token)
    anon = TestClient(main.app)

    s1 = owner.post(f"/api/v1/chats/{cid}/share", json={}).json()["id"]
    assert owner.delete(f"/api/v1/chats/{cid}/share").status_code == 200
    assert anon.get(f"/api/v1/shares/{s1}").status_code == 404

    s2 = owner.post(f"/api/v1/chats/{cid}/share", json={}).json()["id"]
    assert s2 != s1
    assert anon.get(f"/api/v1/shares/{s2}").status_code == 200


def test_media_and_webpage_snapshot_scoping_and_continue(isolated_db):
    author, author_token = _make_user("author@example.com", "Author", "sub-a")
    viewer, viewer_token = _make_user("viewer@example.com", "Viewer", "sub-v")

    chat = db.create_chat(author["id"], title="Webpage & Files")
    cid = chat["id"]
    img = db.create_image(author["id"], cid, b"\x89PNG\r\n\x1a\nfake", mime="image/png")
    att = db.create_attachment(
        author["id"], cid, "notes.txt", b"hello notes", kind="document", mime="text/plain", text="hello notes"
    )
    other_att = db.create_attachment(
        author["id"], cid, "secret.txt", b"not in branch", kind="document", mime="text/plain", text="secret"
    )
    db.replace_chat_messages(
        cid,
        [
            {
                "uid": "m1",
                "parent_uid": None,
                "branch_index": 0,
                "role": "user",
                "content": "Check my notes",
                "parts": [{"type": "attachment", "attachmentId": att["id"]}],
            },
            {
                "uid": "m2",
                "parent_uid": "m1",
                "branch_index": 0,
                "role": "assistant",
                "content": "Here is your image and site",
                "parts": [{"type": "image", "imageId": img["id"]}],
            },
        ],
    )
    db.set_chat_active_leaf(author["id"], cid, "m2")

    # Create a webpage workspace for the chat
    site = db.create_webpage_site(author["id"], cid, "pkey123")
    ws = sitebox.workspace_dir(site["id"])
    ws.mkdir(parents=True, exist_ok=True)
    (ws / "index.html").write_text("<h1>Frozen v1</h1>", encoding="utf-8")

    author_client = _auth_client(author_token)
    anon = TestClient(main.app)
    viewer_client = _auth_client(viewer_token)

    share = author_client.post(f"/api/v1/chats/{cid}/share", json={}).json()
    sid = share["id"]
    assert share["hasWebpage"] is True
    assert share["hasUploads"] is True

    # Mutate live webpage after sharing; frozen share must still serve v1
    (ws / "index.html").write_text("<h1>Live v2</h1>", encoding="utf-8")
    f_res = anon.get(f"/api/v1/shares/{sid}/webpage/files/index.html")
    assert f_res.status_code == 200
    assert "Frozen v1" in f_res.json()["content"]

    # Share-scoped media serves snapshot items, blocks unreferenced items
    assert anon.get(f"/api/v1/shares/{sid}/images/{img['id']}").status_code == 200
    assert anon.get(f"/api/v1/shares/{sid}/attachments/{att['id']}").status_code == 200
    assert anon.get(f"/api/v1/shares/{sid}/attachments/{other_att['id']}").status_code == 404

    # Viewer continues the chat -> independent cloned chat + cloned webpage
    cont = viewer_client.post(f"/api/v1/shares/{sid}/continue")
    assert cont.status_code == 200
    new_cid = cont.json()["chatId"]
    viewer_chats = {c["id"]: c for c in db.list_chats(viewer["id"])}
    assert new_cid in viewer_chats
    assert len(viewer_chats[new_cid]["messages"]) == 2
    cloned_site = db.get_webpage_site(viewer["id"], new_cid)
    assert cloned_site is not None
    assert (sitebox.workspace_dir(cloned_site["id"]) / "index.html").read_text(encoding="utf-8") == "<h1>Frozen v1</h1>"

    # Deleting original chat cascades share row + frozen site directory
    assert author_client.delete(f"/api/v1/chats/{cid}").status_code == 200
    assert anon.get(f"/api/v1/shares/{sid}").status_code == 404
    assert not shares.shared_site_dir(sid).exists()


def test_adult_mode_gate_and_og_redaction(isolated_db):
    adult_user, adult_token = _make_user("adult@example.com", "Adult", "sub-ad", adult=True)
    minor_user, minor_token = _make_user("minor@example.com", "Minor", "sub-mn", adult=False)
    cid = _seed_chat_with_branch(adult_user["id"])

    adult_client = _auth_client(adult_token)
    minor_client = _auth_client(minor_token)
    anon = TestClient(main.app)

    share = adult_client.post(f"/api/v1/chats/{cid}/share", json={"title": "Sensitive Title"}).json()
    sid = share["id"]
    assert share["isAdult"] is True

    # OG metadata endpoint redacts title for 18+ shares
    meta = anon.get(f"/api/v1/shares/{sid}/meta").json()
    assert meta["isAdult"] is True
    assert "Sensitive Title" not in meta["title"]

    # Minor (Adult mode off) cannot continue an 18+ shared chat
    blocked = minor_client.post(f"/api/v1/shares/{sid}/continue")
    assert blocked.status_code == 403

    # Adult user CAN continue it
    ok = adult_client.post(f"/api/v1/shares/{sid}/continue")
    assert ok.status_code == 200
