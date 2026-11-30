"""减脂食谱接口：小程序只读已发布内容，管理端可 CRUD。"""

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user, require_admin
from ..models import Recipe, User
from ..schemas import (
    RecipeCreate,
    RecipeListOut,
    RecipeOut,
    RecipeUpdate,
)

router = APIRouter(prefix="/recipes", tags=["食谱"])


def _get_or_404(db: Session, recipe_id: int) -> Recipe:
    recipe = db.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="食谱不存在")
    return recipe


@router.get("", response_model=RecipeListOut)
def list_recipes(
    category: str | None = None,
    keyword: str | None = Query(default=None, max_length=64),
    published_only: bool = True,
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conditions = []
    if published_only:
        conditions.append(Recipe.is_published.is_(True))
    if category:
        conditions.append(Recipe.category == category)
    if keyword:
        conditions.append(Recipe.title.like(f"%{keyword}%"))

    total = db.scalar(
        select(func.count()).select_from(Recipe).where(*conditions)
    ) or 0
    rows = (
        db.execute(
            select(Recipe)
            .where(*conditions)
            .order_by(Recipe.sort_order.asc(), Recipe.id.asc())
            .offset(skip)
            .limit(limit)
        )
        .scalars()
        .all()
    )
    return RecipeListOut(items=[RecipeOut.model_validate(r) for r in rows], total=total)


@router.get("/{recipe_id}", response_model=RecipeOut)
def get_recipe(
    recipe_id: int,
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return RecipeOut.model_validate(_get_or_404(db, recipe_id))


@router.post("", response_model=RecipeOut, status_code=status.HTTP_201_CREATED)
def create_recipe(
    payload: RecipeCreate,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    recipe = Recipe(**payload.model_dump())
    db.add(recipe)
    db.commit()
    db.refresh(recipe)
    return RecipeOut.model_validate(recipe)


@router.put("/{recipe_id}", response_model=RecipeOut)
def update_recipe(
    recipe_id: int,
    payload: RecipeUpdate,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    recipe = _get_or_404(db, recipe_id)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(recipe, field, value)
    db.commit()
    db.refresh(recipe)
    return RecipeOut.model_validate(recipe)


@router.delete("/{recipe_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_recipe(
    recipe_id: int,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    recipe = _get_or_404(db, recipe_id)
    db.delete(recipe)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
