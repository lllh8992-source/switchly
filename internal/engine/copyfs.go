package engine

import (
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

// copyFile copies one regular file. Symlinks are refused on purpose: a link in
// a session folder must never make us read or overwrite something elsewhere.
func copyFile(src, dst string) error {
	st, err := os.Lstat(src)
	if err != nil {
		return err
	}
	if st.Mode()&os.ModeSymlink != 0 {
		return fmt.Errorf("refusing symlink %s", src)
	}
	if !st.Mode().IsRegular() {
		return fmt.Errorf("not a regular file: %s", src)
	}
	if err := os.MkdirAll(filepath.Dir(dst), 0o700); err != nil {
		return err
	}
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()

	// write to a temp file then rename, so a crash never leaves half a file
	tmp, err := os.CreateTemp(filepath.Dir(dst), ".switchly-*")
	if err != nil {
		return err
	}
	tmpName := tmp.Name()
	if _, err := io.Copy(tmp, in); err != nil {
		tmp.Close()
		os.Remove(tmpName)
		return err
	}
	if err := tmp.Close(); err != nil {
		os.Remove(tmpName)
		return err
	}
	_ = os.Remove(dst) // Windows rename will not overwrite
	return os.Rename(tmpName, dst)
}

// copyTree copies a directory recursively, skipping symlinks.
func copyTree(src, dst string) error {
	return filepath.WalkDir(src, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return nil // a locked or vanished file must not abort the whole copy
		}
		if d.Type()&fs.ModeSymlink != 0 {
			return nil
		}
		rel, _ := filepath.Rel(src, p)
		target := filepath.Join(dst, rel)
		if d.IsDir() {
			return os.MkdirAll(target, 0o700)
		}
		if err := copyFile(p, target); err != nil {
			return nil // best effort for browser-cache style folders
		}
		return nil
	})
}

// copyAny handles a file, a folder, or a wildcard pattern such as data_*.
// dstRel ending in a slash means "put matches inside this folder".
func copyAny(srcPattern, dstBase, dstRel string, toStore bool) (int, error) {
	srcPattern = filepath.FromSlash(strings.ReplaceAll(srcPattern, `\`, "/"))
	dstRel = strings.ReplaceAll(dstRel, `\`, "/")
	intoDir := strings.HasSuffix(dstRel, "/")

	var matches []string
	if strings.ContainsAny(srcPattern, "*?") {
		m, err := filepath.Glob(srcPattern)
		if err != nil {
			return 0, err
		}
		matches = m
	} else if _, err := os.Lstat(srcPattern); err == nil {
		matches = []string{srcPattern}
	}

	n := 0
	for _, m := range matches {
		rel := dstRel
		if intoDir {
			rel = filepath.ToSlash(filepath.Join(dstRel, filepath.Base(m)))
		}
		target, ok := safeJoin(dstBase, filepath.FromSlash(rel))
		if !ok {
			return n, fmt.Errorf("blocked path outside store: %s", rel)
		}
		st, err := os.Lstat(m)
		if err != nil {
			continue
		}
		if st.IsDir() {
			if err := copyTree(m, target); err != nil {
				return n, err
			}
		} else if err := copyFile(m, target); err != nil {
			return n, err
		}
		n++
	}
	return n, nil
}

// removeMatches deletes login files from the live location (used before
// restoring another account so the two never mix). Only paths that came from
// the catalogue are ever passed in.
func removeMatches(pattern string) {
	pattern = filepath.FromSlash(strings.ReplaceAll(pattern, `\`, "/"))
	var matches []string
	if strings.ContainsAny(pattern, "*?") {
		matches, _ = filepath.Glob(pattern)
	} else {
		matches = []string{pattern}
	}
	for _, m := range matches {
		if len(filepath.Clean(m)) < 8 { // never act on a drive root or tiny path
			continue
		}
		st, err := os.Lstat(m)
		if err != nil || st.Mode()&os.ModeSymlink != 0 {
			continue
		}
		if st.IsDir() {
			os.RemoveAll(m)
		} else {
			os.Remove(m)
		}
	}
}
