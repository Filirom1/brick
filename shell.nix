{ pkgs ? import <nixpkgs> {} }:

pkgs.mkShell {
  name = "brick-dev-environment";

  packages = with pkgs; [
    nodejs_22
    python3
    chromium
  ];

  shellHook = ''
    echo "Brick development environment"
    echo "Node.js: $(node --version)"
  '';
}
