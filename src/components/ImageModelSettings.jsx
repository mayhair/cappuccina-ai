import { useState } from 'react'
import { useLanguage } from '../i18n/LanguageProvider'
import { setImageModel } from '../api/authClient'

const IMAGE_MODEL_OPTIONS = [
  {
    value: 'flare',
    nameKey: 'settings.images.flareName',
    descKey: 'settings.images.flareDesc',
    isDefault: true,
  },
  {
    value: 'sunburst',
    nameKey: 'settings.images.sunburstName',
    descKey: 'settings.images.sunburstDesc',
    isDefault: false,
  },
]

// The Images section of Settings: lets the user switch between GPT Image Flare
// (default, faster) and GPT Image Sunburst (slower, higher quality). Saved on
// the user account, so it applies to every chat.
export function ImageModelSettings({ user, onUserUpdated }) {
  const { t } = useLanguage()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const selected = user.imageModel === 'sunburst' ? 'sunburst' : 'flare'

  const select = async (model) => {
    if (busy || model === selected) return
    setBusy(true)
    setError('')
    try {
      onUserUpdated(await setImageModel(model))
    } catch (err) {
      setError(err.message || t('settings.error.generic'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="settings-section">
      <h4>{t('settings.images.model')}</h4>
      <div className="settings-form">
        <p className="settings-hint">{t('settings.images.hint')}</p>
        <div
          className="image-model-picker"
          role="radiogroup"
          aria-label={t('settings.images.model')}
        >
          {IMAGE_MODEL_OPTIONS.map(({ value, nameKey, descKey, isDefault }) => {
            const active = selected === value
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={active}
                className={`image-model-option${active ? ' active' : ''}`}
                onClick={() => select(value)}
                disabled={busy}
              >
                <span className="image-model-option-head">
                  <span className="image-model-option-title">
                    <span className="image-model-option-name">{t(nameKey)}</span>
                    {isDefault && (
                      <span className="image-model-badge">{t('settings.images.defaultBadge')}</span>
                    )}
                  </span>
                  <span className="image-model-radio" aria-hidden="true" />
                </span>
                <span className="image-model-option-desc">{t(descKey)}</span>
              </button>
            )
          })}
        </div>
        {error && (
          <p className="settings-msg error" role="alert">
            {error}
          </p>
        )}
      </div>
    </section>
  )
}
