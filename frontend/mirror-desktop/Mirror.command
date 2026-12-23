#!/bin/zsh
set -eu
cd "${0:A:h}"
umask 077
if ! python3 -c 'import sys, tkinter; assert sys.version_info >= (3, 11)' 2>/dev/null; then
  echo 'Install Python 3.13 from python.org (including Tk), then reopen Mirror.'
  exit 1
fi
if [[ ! -x .venv/bin/python ]]; then python3 -m venv .venv; fi
if ! .venv/bin/python -c 'import xlwings, AppKit' 2>/dev/null; then
  .venv/bin/python -m pip install --disable-pip-version-check -r requirements.txt
fi
exec .venv/bin/python mirror.py
