"""Rebuild only the recorded dry-sand footsteps and their solo preview."""
from pathlib import Path
import subprocess
import sys

recipe = Path(__file__).resolve().parents[1] / 'docs/audio/foley/sand'
subprocess.run([sys.executable, '-B', 'make.py', '--install'], cwd=recipe, check=True)
