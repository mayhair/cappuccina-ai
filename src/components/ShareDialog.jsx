import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  CloseIcon,
  CopyIcon,
  CheckIcon,
  TrashIcon,
  ShieldIcon,
  RefreshIcon,
} from './Icons'
import {
  buildShareUrl,
  createOrUpdateShare,
  getChatShareStatus,
  revokeChatShare,
} from '../api/shareClient'
import { useLanguage } from '../i18n/LanguageProvider'

export function ShareDialog({ chat, open, onClose, onShareChanged }) {
  const { t } = useLanguage()
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState('') // 'save' | 'revoke' | ''
  const [error, setError] = useState('')
  const [status, setStatus] = useState(null)
  const [title, setTitle] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!open || !chat?.id) return
    let active = true
    setLoading(true)
    setError('')
    setCopied(false)
    setTitle(chat.title === 'New chat' ? '' : chat.title || '')

    getChatShareStatus(chat.id)
      .then((data) => {
        if (!active) return
        setStatus(data)
        if (data?.share?.title) setTitle(data.share.title)
        else if (chat.title && chat.title !== 'New chat') setTitle(chat.title)
      })
      .catch((err) => {
        if (!active) return
        setError(err.message || t('share.dialog.loadError'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [open, chat?.id, chat?.title, t])

  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, busy, onClose])

  if (!open || !chat) return null

  const share = status?.share ?? null
  const shareUrl = share ? buildShareUrl(share.id) : ''
  const titleDirty = Boolean(share && title.trim() && title.trim() !== share.title)
  const needsUpdate = Boolean(share && (status?.hasUpdates || titleDirty))
  const uploadNames = status?.uploadNames ?? []
  const uploadCount = status?.uploadCount ?? 0
  const messageCount = status?.messageCount ?? 0
  const isAdult = Boolean(status?.isAdult)
  const hasWebpage = Boolean(status?.hasWebpage)

  const handleCreateOrUpdate = async () => {
    if (busy) return
    if (messageCount === 0) {
      setError(t('share.dialog.emptyError'))
      return
    }
    setBusy('save')
    setError('')
    try {
      const saved = await createOrUpdateShare(chat.id, { title: title.trim() || null })
      const refreshed = await getChatShareStatus(chat.id)
      setStatus(refreshed)
      setTitle(saved.title)
      onShareChanged?.(chat.id, saved.id)
    } catch (err) {
      setError(err.message || t('share.dialog.loadError'))
    } finally {
      setBusy('')
    }
  }

  const handleRevoke = async () => {
    if (busy) return
    setBusy('revoke')
    setError('')
    try {
      await revokeChatShare(chat.id)
      const refreshed = await getChatShareStatus(chat.id)
      setStatus(refreshed)
      onShareChanged?.(chat.id, null)
    } catch (err) {
      setError(err.message || t('share.dialog.loadError'))
    } finally {
      setBusy('')
    }
  }

  const handleCopy = async () => {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard blocked; input is selectable.
    }
  }

  const uploadPreviewNames =
    uploadNames.length <= 2
      ? uploadNames.join(', ')
      : `${uploadNames.slice(0, 2).join(', ')} +${uploadNames.length - 2}`

  return createPortal(
    <div
      className="share-veil"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-dialog-title"
      onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}
    >
      <div className="share-modal">
        <div className="share-modal-head">
          <div>
            <h2 id="share-dialog-title">
              {share ? t('share.dialog.titleManage') : t('share.dialog.titleCreate')}
            </h2>
            <p>{share ? t('share.dialog.descManage') : t('share.dialog.descCreate')}</p>
          </div>
          <button
            type="button"
            className="share-close-btn"
            aria-label={t('common.close')}
            onClick={onClose}
            disabled={Boolean(busy)}
          >
            <CloseIcon />
          </button>
        </div>

        {loading ? (
          <div className="share-loading" aria-live="polite">
            {t('common.loading') || 'Loading…'}
          </div>
        ) : (
          <>
            <div className="share-field">
              <label className="share-label" htmlFor="share-title-input">
                {t('share.dialog.titleLabel')}
              </label>
              <input
                id="share-title-input"
                className="settings-input"
                type="text"
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('share.dialog.titlePlaceholder')}
              />
            </div>

            {share && (
              <div className="share-field">
                <label className="share-label" htmlFor="share-url-input">
                  {t('share.dialog.urlLabel')}
                </label>
                <div className="share-url-row">
                  <input
                    id="share-url-input"
                    className="share-url-input"
                    type="text"
                    readOnly
                    value={shareUrl}
                    onFocus={(e) => e.target.select()}
                  />
                  <button
                    type="button"
                    className="share-btn-primary"
                    onClick={handleCopy}
                  >
                    {copied ? <CheckIcon /> : <CopyIcon />}
                    {copied ? t('share.dialog.copied') : t('share.dialog.copy')}
                  </button>
                </div>
              </div>
            )}

            <div className="share-meta-pills">
              <span className="share-pill">{t('share.dialog.anonymous')}</span>
              <span className="share-pill">
                {t('share.dialog.branchMessages', { n: messageCount })}
              </span>
              {hasWebpage && (
                <span className="share-pill pink">{t('share.dialog.includesWebpage')}</span>
              )}
              {isAdult && (
                <span className="share-pill adult">{t('share.dialog.adultGateBadge')}</span>
              )}
            </div>

            {uploadCount > 0 && (
              <div className="share-notice warn" role="note">
                <span>
                  {t('share.dialog.uploadWarning', {
                    n: uploadCount,
                    names: uploadPreviewNames,
                  })}
                </span>
              </div>
            )}

            {isAdult && (
              <div className="share-notice danger" role="note">
                <ShieldIcon />
                <span>{t('share.dialog.adultNotice')}</span>
              </div>
            )}

            {share && status?.hasUpdates && (
              <div className="share-notice info" role="note">
                <RefreshIcon />
                <span>{t('share.dialog.staleNotice')}</span>
              </div>
            )}

            {error && (
              <p className="settings-msg error" role="alert">
                {error}
              </p>
            )}

            <div className="share-modal-footer">
              {share ? (
                <button
                  type="button"
                  className="share-btn-danger-ghost"
                  onClick={handleRevoke}
                  disabled={Boolean(busy)}
                >
                  <TrashIcon />
                  {busy === 'revoke' ? t('share.dialog.revoking') : t('share.dialog.revoke')}
                </button>
              ) : (
                <span className="share-hint-inline">{t('share.dialog.unlistedHint')}</span>
              )}

              <div className="share-modal-footer-right">
                {!share ? (
                  <>
                    <button
                      type="button"
                      className="share-btn-secondary"
                      onClick={onClose}
                      disabled={Boolean(busy)}
                    >
                      {t('share.dialog.cancel')}
                    </button>
                    <button
                      type="button"
                      className="share-btn-primary"
                      onClick={handleCreateOrUpdate}
                      disabled={Boolean(busy) || messageCount === 0}
                    >
                      {busy === 'save' ? t('share.dialog.creating') : t('share.dialog.create')}
                    </button>
                  </>
                ) : needsUpdate ? (
                  <button
                    type="button"
                    className="share-btn-primary"
                    onClick={handleCreateOrUpdate}
                    disabled={Boolean(busy)}
                  >
                    {busy === 'save' ? t('share.dialog.updating') : t('share.dialog.update')}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="share-btn-secondary"
                    onClick={onClose}
                  >
                    {t('share.dialog.done')}
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  )
}
