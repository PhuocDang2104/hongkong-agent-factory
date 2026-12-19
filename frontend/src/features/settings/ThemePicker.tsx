import { useApp } from '@/app/providers'
import { useText } from '@/shared/i18n'
export function ThemePicker() {
  const { prefs, save } = useApp(),
    t = useText()
  return (
    <div className="themes">
      {(['harbour-day', 'neon-night', 'jade-classic', 'blueprint'] as const).map((name, i) => (
        <button
          key={name}
          aria-pressed={prefs.theme === name}
          onClick={() => save({ theme: name, view: 'pixel' })}
        >
          <span style={{ backgroundColor: ['#54898F', '#323F77', '#438573', '#205889'][i] }} />
          {t(
            ['Harbour Day', 'Neon Night', 'Jade Classic', 'Blueprint'][i],
            ['維港日光', '霓虹夜色', '經典翡翠', '藍圖'][i],
          )}
        </button>
      ))}
    </div>
  )
}
