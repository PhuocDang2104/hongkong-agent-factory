import { useApp } from '../providers'
import { ThemePicker } from '@/features/settings'
import { useText } from '@/shared/i18n'
export function SettingsPage() {
  const { user, prefs, save, config, go } = useApp(),
    t = useText()
  return (
    <main className="pad scroll settings">
      <h2>{t('Settings', '設定')}</h2>
      <p>
        {user.name} · {user.role}
      </p>
      <section>
        <h3>{t('Pixel theme', '像素主題')}</h3>
        <ThemePicker />
      </section>
      <section className="form">
        <label>
          {t('Language', '語言')}
          <select
            value={prefs.locale}
            onChange={(e) => save({ locale: e.target.value === 'en-HK' ? 'en-HK' : 'zh-Hant-HK' })}
          >
            <option>en-HK</option>
            <option>zh-Hant-HK</option>
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={!prefs.motion}
            onChange={(e) => save({ motion: !e.target.checked })}
          />{' '}
          {t('Reduce motion', '減少動態效果')}
        </label>
        <label>
          {t('Default zoom', '預設縮放')} · {Math.round(prefs.zoom * 100)}%
          <input
            type="range"
            min=".6"
            max="3"
            step=".1"
            value={prefs.zoom}
            onChange={(e) => save({ zoom: Number(e.target.value) })}
          />
        </label>
      </section>
      <section>
        <small>
          {t('Assistant', '助理')} · {config.model} / 3D · {String(config.three_enabled)} /{' '}
          {t('Voice disabled', '語音已停用')}
        </small>
      </section>
      <button className="primary" onClick={() => go('/')}>
        {t('Back to office', '返回辦公室')}
      </button>
    </main>
  )
}
