# Copyright 2023-2026 The Khronos Group Inc.
# SPDX-License-Identifier: Apache-2.0

# Makefile for Vulkan Documentation Project
# This exists because we cannot just run the Antora playbook on the
# repository sources, since we are not yet using Antora Collector to do
# all the preprocessing on the repositories required to make their
# contents compatible with Antora.

# The Antora UI and components each exist in separate git repositories.
# They must be present as subdirectories, but are *not* git submodules.
# They could be separate repository clones, or links elsewhere.

# Targets:
# 'init' - updates whatever the current branch is in each repository,
#   then installs npm dependencies.
#   This need only be done when switching branches.
#   This Makefile itself does no branch selection.
# 'build-ui' - builds the Antora UI package.
# 'prep-sources' - prepare each repository's files for Antora.
# This has subtargets for the separate repos:
#   'prep-glsl' - OpenGL Shading Language specification
#   'prep-spirv' - SPIR-V Specification
#   'prep-guide' - Vulkan Guide
#   'prep-samples' - Vulkan Samples
#   'prep-docs' - Vulkan Specification, Feature Descriptions,
#	and Reference Pages
#   'prep-tutorials' - Vulkan Tutorials
# 'build-site' - builds the Antora site after prep-sources.
# 'clean' - cleans the Antora site

# UI and component repositories which must exist as subdirectories to build
REPONAMES = GLSL SPIRV-Docs Vulkan-Guide Vulkan-Samples Vulkan-Docs Vulkan-Tutorial

# Directories (mostly repos) with their own npm infrastructure
DIRSWITHNODE = . docs-site Vulkan-Docs

# Repositories with submodules
REPOS_WITH_SUBMODULES = SPIRV-Docs

# Initialize subdirectory repositories and modules
# There are no longer any modules
init: subrepos
	for repo in $(REPONAMES) ; do \
	    (echo Pulling repo $$repo: && cd $$repo && git pull) ; \
	done
	# Temporary workaround to use 'antora' branch of SPIRV-Docs until
	# that's merged to main.
	for repo in $(REPOS_WITH_SUBMODULES) ; do \
	    if test "$repo" == "SPIRV-Docs" ; then \
		git switch antora ; \
	    fi ; \
	    (cd $$repo && git submodule init) ; \
	done
	# Install various node modules
	# Don't clean the cache (see 'npm cache clean' output for more)
	# npm cache clean --force
	for dir in $(DIRSWITHNODE) ; do \
	    (echo Installing node modules in $$dir: && cd $$dir && npm install) & \
	done ; wait

subrepos:
	for repo in $(REPONAMES) ; do \
	    echo Cloning $$repo && \
	    if test -d $$repo ; then \
		echo "Not cloning repo $$repo, already exists" ; \
	    else \
		git clone git@github.com:KhronosGroup/$$repo.git ; \
	    fi ; \
	done

# Build UI bundle
build-ui:
	npx update-browserslist-db@latest && \
	    ./node_modules/gulp/bin/gulp.js --version && \
	    ./node_modules/gulp/bin/gulp.js bundle
	# Creates build/ui-bundle.zip
	cp build/ui-bundle.zip docs-site

# Prepare component antora sources
prep-sources: prep-glsl prep-spirv prep-guide prep-samples prep-docs prep-tutorial

prep-glsl:
	make -C GLSL clean setup_antora

prep-spirv:
	$(MAKE) -C SPIRV-Docs build-printspec
	$(MAKE) -C SPIRV-Docs/specs DOS2UNIX=true clean setup_spirv_antora

prep-guide:
	make -C Vulkan-Guide -f antora/Makefile clean setup

prep-samples:
	cd Vulkan-Samples && cmake -H"." -B"build/unix" -DVKB_GENERATE_ANTORA_SITE=ON

# Prepare Vulkan-Docs
GENPATH = Vulkan-Docs/antora/spec/modules/ROOT/partials/gen
prep-docs:
	cd Vulkan-Docs && ./makeSpec -clean -spec all setup_antora -j$(shell nproc)
	cp $(GENPATH)/apimap.cjs \
	   $(GENPATH)/pageMap.cjs \
	   $(GENPATH)/xrefMap.cjs \
	   docs-site/js/

prep-tutorial:
	make -C Vulkan-Tutorial/antora setup_tutorial

# Build Antora site
# CI is needed as an environment variable which helps cause suppression
# of the "Edit this Page" link otherwise generated.
export CI = true
build-site:
	cd docs-site && npx antora antora-playbook.yml --cache-dir .antora-cache

build-uitest:
	cd docs-site && npx antora --to-dir build/uitest uitest.yml --stacktrace

# Clean Antora site (but not prepared component sources)
clean:
	rm -rf docs-site/build/site

