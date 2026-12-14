import { useCallback, useEffect, useState } from 'react'
import { CopyIcon, CheckIcon, ExternalLinkIcon, TrashIcon } from './Icons'
import { buildShareUrl, listMyShares, revokeShareById } from '../api/shareClient'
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

export function SharedLinksManager({ onShareRevoked }) {
  const { t } = useLanguage()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [copiedId, setCopiedId] = useState(null)
  const [revokingId, setRevokingId] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await listMyShares()
      setItems(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(err.message || t('share.settings.loadError'))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    load()
  }, [load])

  const handleCopy = async (id) => {
    try {
      await navigator.clipboard.writeText(buildShareUrl(id))
      setCopiedId(id)
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600)
    } catch {
      // Clipboard unavailable
    }
  }

  const handleRevoke = async (item) => {
    if (revokingId) return
    setRevokingId(item.id)
    setError('')
    try {
      await revokeShareById(item.id)
      setItems((prev) => prev.filter((x) => x.id !== item.id))
      onShareRevoked?.(item.chatId)
    } catch (err) {
      setError(err.message || t('share.settings.loadError'))
    } finally {
      setRevokingId(null)
    }
  }

  return (
    <div className="shared-links-manager">
      <p className="settings-hint" style={{ marginTop: 0 }}>
        {t('share.settings.intro')}
      </p>

      {error && (
        <p className="settings-msg error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <div className="share-loading">Loading…</div>
      ) : items.length === 0 ? (
        <div className="share-empty-box">
          <p className="share-empty-title">{t('share.settings.emptyTitle')}</p>
          <p className="share-empty-body">{t('share.settings.emptyBody')}</p>
        </div>
      ) : (
        <div className="share-settings-list">
          {items.map((item) => (
            <div key={item.id} className="share-settings-row">
              <div className="share-settings-info">
                <div className="share-settings-title">
                  <span>{item.title}</span>
                  {item.mode === 'story' && (
                    <span className="share-pill lilac">{t('mode.story')}</span>
                  )}
                  {item.mode === 'tutor' && (
                    <span className="share-pill">{t('mode.tutor')}</span>
                  )}
                  {item.hasWebpage && (
                    <span className="share-pill pink">{t('share.settings.webpage')}</span>
                  )}
                  {item.isAdult && <span className="share-pill adult">18+</span>}
                </div>
                <div className="share-settings-sub">
                  <span>{formatDate(item.updatedAt)}</span>
                  <span>{t('share.settings.messages', { n: item.messageCount })}</span>
                  {item.hasUploads && <span>{t('share.settings.uploads')}</span>}
                </div>
              </div>
              <div className="share-settings-actions">
                <button
                  type="button"
                  className="share-mini-btn"
                  onClick={() => handleCopy(item.id)}
                >
                  {copiedId === item.id ? <CheckIcon /> : <CopyIcon />}
                  {copiedId === item.id
                    ? t('share.settings.copied')
                    : t('share.settings.copy')}
                </button>
                <a
                  className="share-mini-btn"
                  href={buildShareUrl(item.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLinkIcon />
                  {t('share.settings.open')}
                </a>
                <button
                  type="button"
                  className="share-mini-btn danger"
                  disabled={revokingId === item.id}
                  onClick={() => handleRevoke(item)}
                >
                  <TrashIcon />
                  {revokingId === item.id
                    ? t('share.settings.revoking')
                    : t('share.settings.revoke')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
