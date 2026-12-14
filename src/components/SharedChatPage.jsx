import { useEffect, useMemo, useState } from 'react'
import {
  ChevronIcon,
  DownloadIcon,
  FileIcon,
  LinkOffIcon,
  ShieldIcon,
  SunIcon,
  MoonIcon,
  WindowIcon,
} from './Icons'
import { Sky } from './LandingPage'
import { Markdown } from '../lib/markdown'
import { EmojiText } from '../lib/emoji'
import { navigate, saveReturnTo } from '../lib/router'
import {
  continueSharedChat,
  getPublicShare,
  getSharedWebpage,
  getSharedWebpageFile,
  sharedAttachmentUrl,
  sharedImageUrl,
  sharedWebpageDownloadUrl,
} from '../api/shareClient'
import { useLanguage } from '../i18n/LanguageProvider'

function formatDate(iso) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
  } catch {
    return ''
  }
}

function formatBytes(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function SharedWebpagePane({ shareId, title }) {
  const { t } = useLanguage()
  const [tab, setTab] = useState('preview')
  const [env, setEnv] = useState(null)
  const [selectedPath, setSelectedPath] = useState('')
  const [fileData, setFileData] = useState(null)
  const [loadingFile, setLoadingFile] = useState(false)

  useEffect(() => {
    let active = true
    getSharedWebpage(shareId)
      .then((data) => {
        if (!active) return
        setEnv(data)
        const first =
          data?.files?.find((f) => f.path === 'index.html')?.path ||
          data?.files?.[0]?.path ||
          ''
        setSelectedPath(first)
      })
      .catch(() => {
        if (active) setEnv({ files: [], previewUrl: null })
      })
    return () => {
      active = false
    }
  }, [shareId])

  useEffect(() => {
    if (tab !== 'code' || !selectedPath) return
    let active = true
    setLoadingFile(true)
    getSharedWebpageFile(shareId, selectedPath)
      .then((res) => {
        if (active) setFileData(res)
      })
      .catch(() => {
        if (active) setFileData(null)
      })
      .finally(() => {
        if (active) setLoadingFile(false)
      })
    return () => {
      active = false
    }
  }, [shareId, tab, selectedPath])

  return (
    <aside className="shared-canvas-pane" aria-label={title}>
      <div className="shared-canvas-head">
        <div className="shared-seg-group" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'preview'}
            className={`shared-seg-btn${tab === 'preview' ? ' active' : ''}`}
            onClick={() => setTab('preview')}
          >
            {t('share.page.previewTab')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'code'}
            className={`shared-seg-btn${tab === 'code' ? ' active' : ''}`}
            onClick={() => setTab('code')}
          >
            {t('share.page.codeTab')}
          </button>
        </div>
        <a
          className="share-mini-btn"
          href={sharedWebpageDownloadUrl(shareId)}
          download
        >
          <DownloadIcon />
          {t('share.page.downloadZip')}
        </a>
      </div>

      {tab === 'preview' ? (
        <div className="shared-canvas-preview">
          {env?.previewUrl ? (
            <iframe
              title={title}
              src={env.previewUrl}
              sandbox="allow-scripts allow-forms allow-popups allow-modals"
              className="shared-canvas-iframe"
            />
          ) : (
            <div className="share-loading">Loading preview…</div>
          )}
        </div>
      ) : (
        <div className="shared-canvas-code">
          {env?.files?.length > 0 && (
            <div className="shared-file-bar">
              <select
                className="shared-file-select"
                value={selectedPath}
                onChange={(e) => setSelectedPath(e.target.value)}
                aria-label="Select file"
              >
                {env.files.map((f) => (
                  <option key={f.path} value={f.path}>
                    {f.path}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="shared-code-scroll">
            {loadingFile ? (
              <div className="share-loading">Loading file…</div>
            ) : fileData?.binary ? (
              <div className="share-loading">Binary file ({formatBytes(fileData.size)})</div>
            ) : (
              <pre className="shared-code-pre">{fileData?.content ?? ''}</pre>
            )}
          </div>
        </div>
      )}
    </aside>
  )
}

export function SharedChatPage({
  shareId,
  user,
  theme,
  onToggleTheme,
  onContinued,
}) {
  const { t } = useLanguage()
  const [share, setShare] = useState(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [adultConfirmed, setAdultConfirmed] = useState(false)
  const [canvasOpen, setCanvasOpen] = useState(true)
  const [continuing, setContinuing] = useState(false)
  const [continueError, setContinueError] = useState('')

  // Client-side noindex safeguard alongside the Worker header/meta
  useEffect(() => {
    let meta = document.querySelector('meta[name="robots"]')
    const created = !meta
    const prev = meta?.getAttribute('content') ?? ''
    if (!meta) {
      meta = document.createElement('meta')
      meta.setAttribute('name', 'robots')
      document.head.appendChild(meta)
    }
    meta.setAttribute('content', 'noindex, nofollow')
    return () => {
      if (created) meta.remove()
      else meta.setAttribute('content', prev)
    }
  }, [])

  useEffect(() => {
    let active = true
    setLoading(true)
    setNotFound(false)
    setAdultConfirmed(false)
    setContinueError('')

    getPublicShare(shareId)
      .then((data) => {
        if (!active) return
        setShare(data)
        setCanvasOpen(Boolean(data?.hasWebpage))
        document.title = data?.isAdult
          ? 'Shared chat (18+) — Ballerina Cappuccina'
          : `${data?.title || 'Shared chat'} — Ballerina Cappuccina`
      })
      .catch(() => {
        if (!active) return
        setNotFound(true)
        setShare(null)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [shareId])

  const attachmentsById = useMemo(() => share?.attachments || {}, [share])

  const handleContinue = async () => {
    if (!share || continuing) return
    if (!user) {
      saveReturnTo(`/s/${encodeURIComponent(share.id)}`)
      navigate('/')
      return
    }
    if (share.isAdult && !user.adultMode) {
      setContinueError(t('share.page.continueAdultBlocked'))
      return
    }
    setContinuing(true)
    setContinueError('')
    try {
      const res = await continueSharedChat(share.id)
      if (res?.chatId) {
        await onContinued?.(res.chatId)
      }
    } catch (err) {
      setContinueError(err.message || t('share.dialog.loadError'))
    } finally {
      setContinuing(false)
    }
  }

  if (loading) {
    return (
      <div className="shared-shell">
        <Sky theme={theme} />
      </div>
    )
  }

  if (notFound || !share) {
    return (
      <div className="shared-shell">
        <Sky theme={theme} />
        <div className="shared-gate-wrap">
          <div className="shared-gate-card">
            <div className="shared-gate-icon soft">
              <LinkOffIcon />
            </div>
            <h1>{t('share.page.notFoundTitle')}</h1>
            <p>{t('share.page.notFoundBody')}</p>
            <div className="shared-gate-actions">
              <button
                type="button"
                className="share-btn-primary"
                onClick={() => navigate('/')}
              >
                {t('share.page.notFoundCta')}
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const isSignedInMinor = Boolean(share.isAdult && user && !user.adultMode)
  if (share.isAdult && (isSignedInMinor || !adultConfirmed)) {
    return (
      <div className="shared-shell">
        <Sky theme={theme} />
        <div className="shared-gate-wrap">
          <div className="shared-gate-card">
            <div className="shared-gate-icon">
              <ShieldIcon />
            </div>
            <span className="share-pill adult">{t('share.page.adultBadge')}</span>
            <h1>{t('share.page.adultTitle')}</h1>
            <p>
              {isSignedInMinor
                ? t('share.page.adultBodyMinor')
                : t('share.page.adultBodyVisitor')}
            </p>
            <div className="shared-gate-actions">
              {isSignedInMinor ? (
                <>
                  <button
                    type="button"
                    className="share-btn-primary"
                    onClick={() => navigate('/')}
                  >
                    {t('share.page.adultBack')}
                  </button>
                  <button
                    type="button"
                    className="share-btn-secondary"
                    onClick={() => navigate('/?settings=adult')}
                  >
                    {t('share.page.adultSettings')}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="share-btn-primary"
                    onClick={() => setAdultConfirmed(true)}
                  >
                    {t('share.page.adultConfirm')}
                  </button>
                  <button
                    type="button"
                    className="share-btn-secondary"
                    onClick={() => navigate('/')}
                  >
                    {t('share.page.adultBack')}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }

  const showCanvas = Boolean(share.hasWebpage && canvasOpen)
  const story = share.mode === 'story' ? share.story : null
  const chapters = share.mode === 'story' ? share.chapters || [] : []

  return (
    <div className="shared-shell">
      <Sky theme={theme} />
      <div className="shared-page">
        <header className="shared-topbar">
          <div className="shared-brand-group">
            <button
              type="button"
              className="shared-avatar-link"
              onClick={() => navigate('/')}
              aria-label="Ballerina Cappuccina"
            >
              <img src="/plates/msg-avatar.webp" alt="" />
            </button>
            <div className="shared-title-stack">
              <h1 className="shared-title-chip">
                <EmojiText text={share.title} />
              </h1>
              <span className="share-pill">
                {t('share.page.snapshotMeta', { date: formatDate(share.updatedAt) })}
              </span>
              {share.mode === 'story' && (
                <span className="share-pill lilac">{t('mode.story')}</span>
              )}
              {share.mode === 'tutor' && (
                <span className="share-pill">{t('mode.tutor')}</span>
              )}
              {share.isAdult && <span className="share-pill adult">18+</span>}
            </div>
          </div>

          <div className="shared-topbar-actions">
            {share.hasWebpage && (
              <button
                type="button"
                className={`ctrl-btn has-tip${canvasOpen ? ' is-on' : ''}`}
                data-tip={canvasOpen ? t('share.page.hideWebpage') : t('share.page.showWebpage')}
                aria-label={canvasOpen ? t('share.page.hideWebpage') : t('share.page.showWebpage')}
                aria-pressed={canvasOpen}
                onClick={() => setCanvasOpen((v) => !v)}
              >
                <WindowIcon />
              </button>
            )}
            <button
              type="button"
              className="ctrl-btn"
              onClick={onToggleTheme}
              aria-label={t('theme.group')}
            >
              {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
            </button>
            <button
              type="button"
              className="share-btn-primary"
              onClick={handleContinue}
              disabled={continuing}
            >
              {continuing ? t('share.page.continuing') : t('share.page.continue')}
            </button>
          </div>
        </header>

        <div className={`shared-body${showCanvas ? ' with-canvas' : ''}`}>
          <main className="shared-thread-scroll">
            <div className="shared-thread">
              {story && (
                <div className="shared-story-banner">
                  {story.scenario && (
                    <p className="shared-story-scenario">{story.scenario}</p>
                  )}
                  <div className="shared-story-cast">
                    {story.withCappuccina !== false && (
                      <span className="share-pill pink">Ballerina Cappuccina</span>
                    )}
                    {(story.cast || []).map((cid) => (
                      <span key={cid} className="share-pill">
                        {cid}
                      </span>
                    ))}
                    {(story.resolvedCharacters || []).map((c, idx) => (
                      <span key={`${c.name}-${idx}`} className="share-pill lilac">
                        {c.name}
                      </span>
                    ))}
                  </div>
                  {chapters.length > 0 && (
                    <details className="shared-disclosure">
                      <summary>
                        <ChevronIcon />
                        {t('share.page.storyChapters', { n: chapters.length })}
                      </summary>
                      <div className="shared-chapters-body">
                        {chapters.map((ch, idx) => (
                          <p key={idx}>
                            <strong>Chapter {idx + 1}:</strong> {ch.text}
                          </p>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              )}

              {(share.messages || []).map((msg, idx) => {
                const isUser = msg.role === 'user'
                const parts = Array.isArray(msg.parts) ? msg.parts : []
                const attParts = parts.filter((p) => p.type === 'attachment' && p.attachmentId)
                const imgParts = parts.filter((p) => p.type === 'image' && p.imageId)
                const tools = Array.isArray(msg.tools) ? msg.tools : []

                return (
                  <div key={msg.id || idx} className={`shared-msg-row ${isUser ? 'user' : 'ai'}`}>
                    {!isUser && (
                      <div className="shared-msg-avatar" aria-hidden="true">
                        <img src="/plates/msg-avatar.webp" alt="" />
                      </div>
                    )}
                    <div className={`shared-bubble ${isUser ? 'user' : 'ai'}`}>
                      {attParts.length > 0 && (
                        <div className="shared-att-list">
                          {attParts.map((p) => {
                            const meta = attachmentsById[p.attachmentId] || {}
                            const url = sharedAttachmentUrl(share.id, p.attachmentId)
                            if (meta.kind === 'image') {
                              return (
                                <a
                                  key={p.attachmentId}
                                  href={url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="shared-inline-img-link"
                                >
                                  <img
                                    src={url}
                                    alt={meta.filename || 'Uploaded image'}
                                    className="shared-inline-img"
                                    loading="lazy"
                                  />
                                </a>
                              )
                            }
                            return (
                              <a
                                key={p.attachmentId}
                                href={url}
                                download={meta.filename || true}
                                className="shared-att-chip"
                              >
                                <FileIcon />
                                <span>{meta.filename || 'Attachment'}</span>
                                {meta.size ? (
                                  <span className="shared-att-size">{formatBytes(meta.size)}</span>
                                ) : null}
                                <DownloadIcon />
                              </a>
                            )
                          })}
                        </div>
                      )}

                      {!isUser && msg.reasoning && (
                        <details className="shared-disclosure">
                          <summary>
                            <ChevronIcon />
                            {msg.thoughtSeconds
                              ? t('share.page.thoughtFor', {
                                  s: Math.max(1, Math.round(msg.thoughtSeconds)),
                                })
                              : t('share.page.thought')}
                          </summary>
                          <div className="shared-reasoning-text">{msg.reasoning}</div>
                        </details>
                      )}

                      {!isUser && tools.length > 0 && (
                        <div className="shared-tool-chips">
                          {tools.map((tool, ti) => (
                            <span key={`${tool.name}-${ti}`} className="shared-tool-chip">
                              {tool.display || tool.name}
                            </span>
                          ))}
                        </div>
                      )}

                      {msg.content && (
                        <div className="shared-msg-content">
                          {isUser ? (
                            <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{msg.content}</p>
                          ) : (
                            <Markdown text={msg.content} />
                          )}
                        </div>
                      )}

                      {imgParts.length > 0 && (
                        <div className="shared-gen-images">
                          {imgParts.map((p) => {
                            const url = sharedImageUrl(share.id, p.imageId)
                            return (
                              <a
                                key={p.imageId}
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="shared-inline-img-link"
                              >
                                <img
                                  src={url}
                                  alt={p.prompt || 'Generated image'}
                                  className="shared-inline-img"
                                  loading="lazy"
                                />
                              </a>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </main>

          {showCanvas && <SharedWebpagePane shareId={share.id} title={share.title} />}
        </div>

        <footer className="shared-bottom-bar">
          <div className="shared-bottom-copy">
            <strong>{t('share.page.footerBrand')}</strong> · {t('share.page.footerDisclaimer')}
            {continueError && (
              <span className="shared-inline-error" role="alert">
                {' '}
                — {continueError}
              </span>
            )}
          </div>
          <div className="shared-bottom-actions">
            <button
              type="button"
              className="share-btn-secondary"
              onClick={() => navigate('/')}
            >
              {t('share.page.startFresh')}
            </button>
            <button
              type="button"
              className="share-btn-primary"
              onClick={handleContinue}
              disabled={continuing}
            >
              {continuing ? t('share.page.continuing') : t('share.page.continue')}
            </button>
          </div>
        </footer>
      </div>
    </div>
  )
}
