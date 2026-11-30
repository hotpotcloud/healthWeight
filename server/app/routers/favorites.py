"""食谱收藏接口：收藏列表、收藏 id、幂等收藏与取消收藏。"""

from fastapi import APIRouter, Body, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import FavoriteRecipe, Recipe, User
from ..schemas import FavoriteIdsOut, FavoriteOut, RecipeListOut, RecipeOut

router = APIRouter(prefix="/favorites", tags=["食谱收藏"])


@router.get("", response_model=RecipeListOut)
def list_favorites(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """按收藏时间倒序，只返回仍存在且已发布的食谱。"""
    rows = (
        db.execute(
            select(Recipe)
            .join(FavoriteRecipe, FavoriteRecipe.recipe_id == Recipe.id)
            .where(
                FavoriteRecipe.user_id == user.id,
                Recipe.is_published.is_(True),
            )
            .order_by(FavoriteRecipe.created_at.desc(), FavoriteRecipe.id.desc())
        )
        .scalars()
        .all()
    )
    return RecipeListOut(
        items=[RecipeOut.model_validate(row) for row in rows],
        total=len(rows),
    )


# 静态路径 /ids 必须注册在 /{recipe_id} 之前，避免被路径参数吞掉。
@router.get("/ids", response_model=FavoriteIdsOut)
def list_favorite_ids(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ids = (
        db.execute(
            select(FavoriteRecipe.recipe_id)
            .where(FavoriteRecipe.user_id == user.id)
            .order_by(FavoriteRecipe.created_at.desc(), FavoriteRecipe.id.desc())
        )
        .scalars()
        .all()
    )
    return FavoriteIdsOut(items=list(ids))


@router.post("", response_model=FavoriteOut, status_code=status.HTTP_201_CREATED)
def add_favorite(
    recipe_id: int = Body(embed=True),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """重复收藏幂等，不产生重复记录。"""
    if db.get(Recipe, recipe_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="食谱不存在")

    favorite = db.execute(
        select(FavoriteRecipe).where(
            FavoriteRecipe.user_id == user.id,
            FavoriteRecipe.recipe_id == recipe_id,
        )
    ).scalar_one_or_none()
    if favorite is None:
        favorite = FavoriteRecipe(user_id=user.id, recipe_id=recipe_id)
        db.add(favorite)
        db.commit()
        db.refresh(favorite)
    return FavoriteOut.model_validate(favorite)


@router.delete("/{recipe_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_favorite(
    recipe_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    favorite = db.execute(
        select(FavoriteRecipe).where(
            FavoriteRecipe.user_id == user.id,
            FavoriteRecipe.recipe_id == recipe_id,
        )
    ).scalar_one_or_none()
    if favorite is not None:
        db.delete(favorite)
        db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
