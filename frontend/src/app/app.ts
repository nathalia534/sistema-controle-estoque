import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { AuthService } from './core/auth/auth.service';
import { ThemeService } from './core/theme.service';
import { ThemePicker } from './shared/theme-picker/theme-picker';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet, ThemePicker],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-theme]': 'theme.current()',
  },
})
export class App {
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly auth = inject(AuthService);
  protected readonly theme = inject(ThemeService);
  protected readonly logoutError = signal('');

  protected logout(): void {
    this.logoutError.set('');
    this.auth.sair().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      error: () => this.logoutError.set('A sessão foi encerrada neste navegador. Não foi possível confirmar o encerramento na API.'),
    });
    void this.router.navigateByUrl('/login', { replaceUrl: true });
  }
}
