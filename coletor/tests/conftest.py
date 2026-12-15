import sys
from pathlib import Path

# Permite `pytest coletor/tests` a partir da raiz do repositório
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
