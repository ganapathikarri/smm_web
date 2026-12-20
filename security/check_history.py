"""Read local Git objects, including deleted files on available refs. Print no file contents.
Run in a FULL trusted clone with Python 3.10+. Supplement with a maintained secret scanner.
Exit 0 = no pattern matches, 1 = review results, 2 = missing or incomplete history.
"""
import io
import os
import re
import subprocess
import sys
import zipfile
from pathlib import Path

def git(*args):
    return subprocess.check_output(["git", *args], env={**os.environ, "GIT_NO_LAZY_FETCH":"1"},
                                   stderr=subprocess.DEVNULL)

rules = {
    "Razorpay key ID": rb"rzp_(?:live|test)_[A-Za-z0-9]{8,}",
    "private key": rb"-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----",
    "token": rb"(?:gh[pousr]_[a-zA-Z0-9]{30,}|github_pat_[\w]{40,}|AIza[\w-]{35}|AKIA[A-Z0-9]{16})",
    "JWT": rb"eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{18,}",
    "embedded credential": rb"""(?im)^\s*["']?[\w.-]*(?:password|secret(?:[-_]base64)?|authkey|panel_key|api[-_]?key)["']?\s*[:=]\s*["']?(?:\$\{[\w.-]+:)?(?!\$\{)[^\s"'}]{6,}""",
}
rules = {k: re.compile(v) for k,v in rules.items()}

def inspect(data, label):
    results = [k for k,v in rules.items() if v.search(data)]
    if results:
        print(label, " | ".join(results))
    return bool(results)

def main():
    if git("rev-parse", "--is-shallow-repository").strip() != b"false":
        print("Full clone required.")
        return 2
    git("rev-parse", "--verify", "HEAD")
    found = incomplete = False
    count = 0
    for line in git("rev-list","--objects","--all","--reflog").splitlines():
        oid, _, path = line.partition(b" ")
        if not path: continue
        obj = oid.decode("ascii")
        if git("cat-file","-t",obj).strip() != b"blob": continue
        count += 1
        label = "blob " + obj[:12]
        name = path.decode("utf-8","replace").lower()
        if name.endswith((".log",".jar",".class",".jar.original",".pem",".p12",".jks",".dump",".sql",".zip")) or (
            Path(name).name.startswith(".env") and not name.endswith(".example")):
            print(label,"review historical artifact or config")
            found = True
        if int(git("cat-file","-s",obj)) > 150*1024*1024:
            print(label,"oversize, inspect separately")
            incomplete = True
            continue
        data = git("cat-file","blob",obj)
        if data.startswith(b"version https://git-lfs.github.com/spec"):
            print(label,"LFS pointer only")
            incomplete = True
        elif data.startswith(b"PK\x03\x04"):
            try:
                with zipfile.ZipFile(io.BytesIO(data)) as archive:
                    budget = 64*1024*1024
                    for item in archive.infolist():
                        if item.is_dir(): continue
                        if item.filename.lower().endswith((".jar",".zip",".jar.original")):
                            if not item.filename.startswith("BOOT-INF/lib/"): incomplete = True
                            continue
                        if item.file_size > min(budget,4*1024*1024):
                            incomplete = True
                            continue
                        budget -= item.file_size
                        found |= inspect(archive.read(item), label + " archive")
            except (zipfile.BadZipFile, RuntimeError, NotImplementedError):
                incomplete = True
        else:
            found |= inspect(data, label)
    print("Git blobs checked",count,"review",found,"incomplete",incomplete)
    return 2 if incomplete or not count else int(found)

if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, subprocess.CalledProcessError):
        print("Unable to read full Git objects. Run inside a trusted full clone.")
        sys.exit(2)
