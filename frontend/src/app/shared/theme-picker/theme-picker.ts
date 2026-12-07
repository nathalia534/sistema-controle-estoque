import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { ThemeService } from '../../core/theme.service';

@Component({
  selector: 'app-theme-picker',
  standalone: true,
  templateUrl: './theme-picker.html',
  styleUrl: './theme-picker.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThemePicker {
  protected readonly theme = inject(ThemeService);

  protected toggleTheme(): void {
    this.theme.setTheme(this.theme.current() === 'contrast' ? 'default' : 'contrast');
  }
}
