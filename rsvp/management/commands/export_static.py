import re
import shutil
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand
from django.template.loader import render_to_string
from django.test import Client, override_settings

from rsvp.forms import PasswordEntryForm, RsvpPersonSelectForm, RsvpQueryForm

# Pages served by ordinary views, rendered through the real URL routes.
PUBLIC_PAGES = [
    'index.html',
    'people.html',
    'photos.html',
    'place.html',
    'travel.html',
    'questions.html',
    'registry.html',
    'rsvp_closed.html',
]

# RSVP pages need a server and database, so they are rendered straight from
# their templates with demo_mode on and driven by rsvp_demo.js instead.
DEMO_PAGES = {
    'password_entry.html': lambda: {'form': PasswordEntryForm()},
    'rsvp.html': lambda: {'form': RsvpQueryForm()},
    'rsvp_family_select.html': lambda: {'families': []},
    'rsvp_select.html': lambda: {'form': RsvpPersonSelectForm(), 'family': None},
    'rsvp_confirmation.html': lambda: {},
}

# Absolute /static/ links only work at a domain root; GitHub Pages serves
# project sites from a subpath, so make them relative.
STATIC_LINK = re.compile(r'(?<=[="\'(])/static/')


class Command(BaseCommand):
    help = "Render the site to plain HTML and static files for GitHub Pages."

    def add_arguments(self, parser):
        parser.add_argument('--out', default='build', help="Output directory (default: build).")

    @override_settings(
        ALLOWED_HOSTS=['testserver'],
        SECURE_SSL_REDIRECT=False,
        STATIC_URL='/static/',
    )
    def handle(self, *args, **options):
        out = Path(options['out']).resolve()
        if out.exists():
            shutil.rmtree(out)
        out.mkdir(parents=True)

        client = Client()
        for page in PUBLIC_PAGES:
            response = client.get(f'/{page}')
            if response.status_code != 200:
                raise RuntimeError(f"{page} returned HTTP {response.status_code}")
            self.write_page(out / page, response.content.decode())

        for page, context in DEMO_PAGES.items():
            html = render_to_string(page, {**context(), 'demo_mode': True})
            self.write_page(out / page, html)

        app_static = Path(settings.BASE_DIR) / 'rsvp' / 'static'
        shutil.copytree(app_static, out / 'static', ignore=shutil.ignore_patterns('admin'))

        # Stop GitHub Pages from running the output through Jekyll.
        (out / '.nojekyll').touch()

        self.stdout.write(self.style.SUCCESS(f"Exported {len(PUBLIC_PAGES) + len(DEMO_PAGES)} pages to {out}"))

    def write_page(self, path, html):
        path.write_text(STATIC_LINK.sub('static/', html), encoding='utf-8')
